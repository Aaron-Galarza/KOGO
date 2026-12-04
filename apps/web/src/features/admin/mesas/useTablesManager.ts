'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/hooks/useToast';
import { getApiError } from '@/utils/apiError';
import { ordersService } from '@/services/orders.service';
import { socketService } from '@/services/socket.service';
import {
  Furniture,
  FurnitureKind,
  TableZone,
  tablesService,
} from '@/services/tables.service';
import { Order } from '@/types';
import { newFurniture, toLayoutItem } from './model';

export function useTablesManager() {
  const { error, msg, showError, showMsg } = useToast(5000);
  const [zones, setZones] = useState<TableZone[]>([]);
  const [zoneId, setZoneId] = useState('');
  const [items, setItems] = useState<Furniture[]>([]);
  const [draft, setDraft] = useState<Furniture[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const selected = (editing ? draft : items).find(
    (item) => item._id === selectedId,
  );

  const refreshFurniture = useCallback(async (id: string) => {
    const result = await tablesService.furniture(id);
    setItems(result);
    return result;
  }, []);

  useEffect(() => {
    let live = true;
    tablesService
      .zones()
      .then((result) => {
        if (!live) return;
        setZones(result);
        setZoneId(result[0]?._id || '');
      })
      .catch((err) => {
        if (live)
          showError(getApiError(err, 'No se pudieron cargar las zonas'));
      });
    return () => {
      live = false;
    };
  }, [showError]);

  useEffect(() => {
    if (!zoneId) return;
    let live = true;
    tablesService
      .furniture(zoneId)
      .then((result) => {
        if (!live) return;
        setItems(result);
        setDraft(result);
      })
      .catch((err) => {
        if (live)
          showError(getApiError(err, 'No se pudieron cargar las mesas'));
      });
    return () => {
      live = false;
    };
  }, [zoneId, showError]);

  useEffect(() => {
    if (!zoneId || editing) return;
    let live = true;
    const refresh = () => {
      tablesService
        .furniture(zoneId)
        .then((result) => {
          if (live) setItems(result);
        })
        .catch(() => {});
      if (selectedId)
        tablesService
          .orders(selectedId)
          .then((result) => {
            if (live) setOrders(result);
          })
          .catch(() => {});
    };
    const interval = setInterval(refresh, 15000);
    socketService.joinKitchen();
    const off = [
      socketService.onOrderCreated(refresh),
      socketService.onOrderUpdated(refresh),
      socketService.onOrderDeleted(refresh),
    ];
    return () => {
      live = false;
      clearInterval(interval);
      off.forEach((unsubscribe) => unsubscribe());
      socketService.leaveKitchen();
    };
  }, [zoneId, editing, selectedId]);

  useEffect(() => {
    if (!selectedId || editing) return;
    let live = true;
    tablesService
      .orders(selectedId)
      .then((result) => {
        if (live) setOrders(result);
      })
      .catch((err) => {
        if (live)
          showError(getApiError(err, 'No se pudieron cargar los pedidos'));
      });
    return () => {
      live = false;
    };
  }, [selectedId, editing, showError]);

  const selectZone = (id: string) => {
    if (editing) return;
    setSelectedId('');
    setOrders([]);
    setItems([]);
    setDraft([]);
    setZoneId(id);
  };

  const saveZone = async (name: string, id?: string): Promise<boolean> => {
    if (editing || busy) return false;
    try {
      setBusy(true);
      const result = id
        ? await tablesService.updateZone(id, { name })
        : await tablesService.createZone({ name });
      const updated = await tablesService.zones();
      setZones(updated);
      selectZone(result._id);
      showMsg('Zona guardada');
      return true;
    } catch (err) {
      showError(getApiError(err, 'No se pudo guardar la zona'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const removeZone = async (id: string) => {
    if (
      busy ||
      !window.confirm(
        '¿Eliminar esta zona y su mobiliario? Los pedidos históricos conservarán su identificación.',
      )
    )
      return;
    try {
      setBusy(true);
      await tablesService.removeZone(id);
      const updated = await tablesService.zones();
      setZones(updated);
      selectZone(updated[0]?._id || '');
      showMsg('Zona eliminada');
    } catch (err) {
      showError(getApiError(err, 'No se pudo eliminar la zona'));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = () => {
    setDraft(items.map((item) => ({ ...item })));
    setSelectedId('');
    setEditing(true);
    setView('map');
  };
  const cancelEdit = () => {
    setDraft(items);
    setEditing(false);
    setSelectedId('');
  };
  const updateDraft = (id: string, change: Partial<Furniture>) => {
    setDraft((current) =>
      current.map((item) => (item._id === id ? { ...item, ...change } : item)),
    );
  };
  const add = (kind: FurnitureKind) => {
    const item = newFurniture(kind, zoneId, draft.length + 1);
    setDraft((current) => [...current, item]);
    setSelectedId(item._id);
  };
  const remove = (id: string) => {
    const item = draft.find((entry) => entry._id === id);
    if (item?.activeOrders) {
      showError('La mesa tiene pedidos activos');
      return;
    }
    setDraft((current) => current.filter((entry) => entry._id !== id));
    setSelectedId('');
  };
  const saveLayout = async () => {
    if (busy) return;
    try {
      setBusy(true);
      const result = await tablesService.saveLayout(
        zoneId,
        draft.map(toLayoutItem),
      );
      setItems(result);
      setDraft(result);
      setEditing(false);
      setSelectedId('');
      showMsg('Plano guardado');
    } catch (err) {
      showError(getApiError(err, 'No se pudo guardar el plano'));
    } finally {
      setBusy(false);
    }
  };

  const selectItem = (id: string) => {
    setSelectedId(id);
    setOrders([]);
  };
  const updateStatus = async (order: Order, status: Order['status']) => {
    if (!order._id || updatingOrderId) return;
    try {
      setUpdatingOrderId(order._id);
      await ordersService.updateOrderStatus(order._id, status);
      const [nextOrders] = await Promise.all([
        tablesService.orders(selectedId),
        refreshFurniture(zoneId),
      ]);
      setOrders(nextOrders);
      showMsg('Pedido actualizado');
    } catch (err) {
      showError(getApiError(err, 'No se pudo actualizar el pedido'));
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return {
    error,
    msg,
    zones,
    zoneId,
    items,
    draft,
    selectedId,
    selected,
    orders,
    view,
    setView,
    editing,
    busy,
    updatingOrderId,
    selectZone,
    saveZone,
    removeZone,
    startEdit,
    cancelEdit,
    updateDraft,
    add,
    remove,
    saveLayout,
    selectItem,
    updateStatus,
  };
}
