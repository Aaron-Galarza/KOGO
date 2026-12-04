'use client';

import { useEffect, useState } from 'react';
import { X, Printer, Ticket } from 'lucide-react';
import { usePOSCart } from '../hooks/usePOSCart';
import { usePOSStore } from '@/stores/pos.store';
import { ordersService } from '@/services/orders.service';
import { updateOrderDeliveryCost } from '@/services/admin.service';
import { couponsService } from '@/services/coupons.service';
import { formatCurrency } from '@/utils/format';
import { printComanda } from '@/utils/comanda';
import { getApiError } from '@/utils/apiError';
import { CartItem, Coupon, OpcionElegida, SelectedAddOn } from '@/types';
import { DeliverySection } from '@/features/delivery/components/DeliverySection';
import { PaymentForm } from '@/features/checkout/components/PaymentForm';
import { ComandaPreview } from './ComandaPreview';
import { POSTableSelector } from './POSTableSelector';
import { reservationsService, type Reservation } from '@/services/reservations.service';
import type { Furniture } from '@/services/tables.service';

interface POSCheckoutProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function POSCheckout({ onClose, onSuccess }: POSCheckoutProps) {
  const { items, subtotal, clearCart } = usePOSCart();

  // Estado de entrega y pago propio del POS (no comparte el carrito público).
  const deliveryType = usePOSStore((s) => s.deliveryType);
  const setDeliveryType = usePOSStore((s) => s.setDeliveryType);
  const deliveryAddress = usePOSStore((s) => s.deliveryAddress);
  const deliveryCoordinates = usePOSStore((s) => s.deliveryCoordinates);
  const deliveryCost = usePOSStore((s) => s.deliveryCost);
  const setDeliveryAddress = usePOSStore((s) => s.setDeliveryAddress);
  const setDeliveryCost = usePOSStore((s) => s.setDeliveryCost);
  const paymentMethod = usePOSStore((s) => s.paymentMethod);
  const setPaymentMethod = usePOSStore((s) => s.setPaymentMethod);

  // Costo de envío manual: solo se usa si el admin necesita corregir lo que
  // calculó el backend (por ejemplo, una dirección fuera de la zona).
  const [manualShipping, setManualShipping] = useState('');
  const [serviceType, setServiceType] = useState<
    'dine_in' | 'pickup' | 'delivery'
  >(deliveryType === 'delivery' ? 'delivery' : 'pickup');
  const [tableId, setTableId] = useState('');
  const [tableName, setTableName] = useState('');
  const [selectedTable, setSelectedTable] = useState<Furniture | null>(null);
  const [tableReservations, setTableReservations] = useState<Reservation[]>([]);
  const [reservationId, setReservationId] = useState('');
  useEffect(() => {
    if (!tableId) return;
    let live = true;
    reservationsService.table(tableId).then((items) => { if (live) setTableReservations(items); }).catch(() => { if (live) setTableReservations([]); });
    return () => { live = false; };
  }, [tableId]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('00');
  const [useCoupon, setUseCoupon] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  const holdPay = paymentMethod || 'cash';
  const discountAmount = appliedCoupon
    ? (subtotal * appliedCoupon.discountPercent) / 100
    : 0;
  const manualCost = Number(manualShipping);
  const hasManualCost =
    manualShipping.trim() !== '' &&
    Number.isFinite(manualCost) &&
    manualCost >= 0;
  const shipping =
    serviceType === 'delivery'
      ? hasManualCost
        ? manualCost
        : deliveryCost
      : 0;
  const total = subtotal - discountAmount + shipping;

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const c = await couponsService.validateCoupon(couponCode, holdPay);
      setAppliedCoupon(c);
      setCouponMsg(`${c.code} - ${c.discountPercent}% desc`);
    } catch (err) {
      setCouponMsg(getApiError(err, 'Cupon invalido'));
      setAppliedCoupon(null);
    }
  };

  const createOrder = async () => {
    if (!name.trim()) {
      setError('Ingresa el nombre del cliente');
      return;
    }
    if (serviceType === 'dine_in' && !tableId) {
      setError('Seleccioná una mesa o barra');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone !== '00' && cleanPhone.length < 10) {
      setError(
        'Telefono invalido (min 10 digitos). Usa "00" para pedidos rapidos sin telefono.',
      );
      return;
    }
    if (serviceType === 'delivery' && deliveryAddress.trim().length < 5) {
      setError('Ingresa la direccion de entrega');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const order = await ordersService.createPosOrder({
        serviceType,
        ...(serviceType === 'dine_in' ? { tableId } : {}),
        ...(serviceType === 'dine_in' && reservationId ? { reservationId } : {}),
        customer: { name, phone: phone || '00' },
        items: items.map((item: CartItem) => ({
          productId: item._id,
          title: item.title || item.name,
          price: item.price,
          quantity: item.quantity || 1,
          additionals: (item.addOns || []).map((a: SelectedAddOn) => ({
            name: a.name,
            addonId: a._id,
            price: a.price,
            quantity: a.quantity || 1,
          })),
          ingredientes: (item.ingredientes || []).map((o: OpcionElegida) => ({
            grupoId: o.grupoId,
            ingredienteId: o.ingredienteId,
            cantidad: o.cantidad || 1,
          })),
        })),
        deliveryType: serviceType === 'delivery' ? 'delivery' : 'pickup',
        paymentMethod: holdPay,
        deliveryAddress:
          serviceType === 'delivery' ? deliveryAddress || null : null,
        deliveryCoordinates:
          serviceType === 'delivery' ? deliveryCoordinates || null : null,
        couponCode: appliedCoupon?.code || null,
      });

      // Si el admin corrigió el envío a mano, se persiste y se imprime con ese valor.
      const overrideShipping =
        serviceType === 'delivery' && hasManualCost ? manualCost : undefined;
      let printed = order;

      if (
        overrideShipping !== undefined &&
        overrideShipping !== (order.deliveryCost ?? 0)
      ) {
        try {
          printed = (await updateOrderDeliveryCost(
            order._id!,
            overrideShipping,
          )) || {
            ...order,
            deliveryCost: overrideShipping,
          };
        } catch {
          /* Si falla el ajuste, imprimir el importe realmente guardado. */
        }
      }

      printComanda(printed, printed.deliveryCost ?? 0);
      clearCart();
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 800);
    } catch (err) {
      setError(getApiError(err, 'No pudimos crear el pedido'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2">
      <div className="bg-white rounded-xl w-full max-w-5xl h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-extrabold font-[var(--font-montserrat)] text-[#212121]">
            Checkout - {formatCurrency(total)}
          </h2>
          <button
            onClick={onClose}
            className="text-[#757575] hover:text-[#212121]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 p-4 overflow-hidden">
          {/* Left: Forms */}
          <div className="md:col-span-2 overflow-y-auto pr-1 space-y-4">
            <div className="rounded-xl bg-orange-50 border border-orange-100 p-4">
              <p className="font-bold text-sm text-[#212121] mb-2">
                Tipo de consumo
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['dine_in', 'En el local'],
                    ['pickup', 'Retiro'],
                    ['delivery', 'Delivery'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    disabled={loading}
                    onClick={() => {
                      setServiceType(value);
                      setDeliveryType(
                        value === 'delivery' ? 'delivery' : 'pickup',
                      );
                      setTableId('');
                      setTableName('');
                      setSelectedTable(null);
                      setTableReservations([]);
                      setReservationId('');
                    }}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold ${serviceType === value ? 'bg-[#D95A2B] text-white' : 'bg-white text-[#494949] border border-orange-200'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {serviceType === 'dine_in' && (
                <POSTableSelector
                  selectedId={tableId}
                  disabled={loading}
                  onError={setError}
                  onSelect={(table) => {
                    setTableId(table?._id || '');
                    setTableName(table?.name || '');
                    setSelectedTable(table);
                    setTableReservations([]);
                    setReservationId('');
                  }}
                />
              )}
              {serviceType === 'dine_in' && selectedTable?.nextReservation && <p className="mt-3 rounded-lg bg-blue-50 p-2 text-xs font-semibold text-blue-800">Próxima reserva: {new Date(selectedTable.nextReservation.start).toLocaleString('es-AR',{timeZone:'America/Argentina/Cordoba'})} · {selectedTable.nextReservation.people} personas. Confirmá que el pedido no afecte esa visita.</p>}
              {serviceType === 'dine_in' && selectedTable?.status === 'reserved' && <p className="mt-3 rounded-lg bg-blue-50 p-2 text-xs font-semibold text-blue-800">Esta mesa tiene una reserva vigente. Verificá la situación antes de crear el pedido.</p>}
              {serviceType === 'dine_in' && tableReservations.some((item)=>item.status==='present') && <label className="mt-3 block text-xs font-semibold">Asociar a reserva presente (opcional)<select value={reservationId} onChange={e=>setReservationId(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="">Sin asociar</option>{tableReservations.filter(item=>item.status==='present').map(item=><option key={item._id} value={item._id}>{item.code} · {item.customer.name}</option>)}</select></label>}
            </div>
            {serviceType === 'delivery' && (
              <DeliverySection
                deliveryType={deliveryType}
                onDeliveryTypeChange={setDeliveryType}
                showTypeSelector={false}
                address={deliveryAddress}
                coordinates={deliveryCoordinates}
                onAddressChange={(address) => setDeliveryAddress(address, null)}
                onAddressSelect={(address, coordinates) =>
                  setDeliveryAddress(address, coordinates)
                }
                onQuote={setDeliveryCost}
                disabled={loading}
                hint="El envío lo calcula el sistema según la distancia; podés corregirlo en el panel de la comanda."
              />
            )}

            <PaymentForm
              disabled={loading}
              value={holdPay}
              onChange={setPaymentMethod}
            />

            <div className="bg-white rounded-lg p-4 shadow-md">
              <h2 className="text-lg font-bold mb-4 font-[var(--font-montserrat)] text-[#212121]">
                Datos del cliente
              </h2>
              {error && (
                <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
                <button
                  type="button"
                  onClick={() => {
                    setUseCoupon(!useCoupon);
                    setCouponCode('');
                    setCouponMsg(null);
                    setAppliedCoupon(null);
                  }}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition ${useCoupon ? 'bg-[#D95A2B] text-white' : 'bg-gray-100 text-[#757575]'}`}
                >
                  <Ticket size={14} /> Cupon? {useCoupon ? 'Si' : 'No'}
                </button>
                {useCoupon && (
                  <div className="flex gap-1 flex-1">
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) =>
                        setCouponCode(
                          e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, ''),
                        )
                      }
                      placeholder="Codigo"
                      className="flex-1 px-3 py-2 border-2 border-gray-300 rounded-lg text-xs font-mono uppercase focus:outline-none focus:border-[#D95A2B]"
                      maxLength={20}
                    />
                    <button
                      type="button"
                      onClick={applyCoupon}
                      className="px-3 py-2 bg-[#D95A2B] text-white rounded-lg text-xs font-semibold hover:bg-[#D94B2B]"
                    >
                      Aplicar
                    </button>
                  </div>
                )}
              </div>
              {couponMsg && (
                <p
                  className={`text-xs -mt-2 ${appliedCoupon ? 'text-green-600' : 'text-red-600'}`}
                >
                  {couponMsg}
                </p>
              )}

              <div className="space-y-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre del cliente"
                  className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg text-sm focus:border-[#D95A2B] focus:outline-none"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Telefono"
                  className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg text-sm focus:border-[#D95A2B] focus:outline-none"
                />
                <button
                  onClick={createOrder}
                  disabled={loading || !name.trim()}
                  className="w-full py-3 bg-[#D95A2B] text-white rounded-xl font-bold hover:bg-[#D94B2B] disabled:bg-gray-400 transition text-lg flex items-center justify-center gap-2"
                >
                  <Printer size={20} />{' '}
                  {loading ? 'Creando...' : 'Crear pedido + Imprimir'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Comanda preview */}
          <ComandaPreview
            serviceType={serviceType}
            tableName={tableName}
            items={items}
            subtotal={subtotal}
            name={name}
            phone={phone}
            appliedCoupon={appliedCoupon}
            manualShipping={manualShipping}
            onManualShippingChange={setManualShipping}
          />
        </div>
      </div>
    </div>
  );
}
