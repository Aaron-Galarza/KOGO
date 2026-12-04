import api from "./api";

export type ReviewStatus = "pending" | "published" | "hidden" | "rejected";
export type Review = {
  _id: string;
  name: string;
  rating: number;
  comment: string;
  response?: string;
  status: ReviewStatus;
  createdAt: string;
};
const data = <T>(response: { data: { data: T } }) => response.data.data;
export const reviewsService = {
  public: () =>
    api
      .get("/reviews")
      .then(data<{ items: Review[]; count: number; average: number }>),
  create: (body: { name: string; rating: number; comment: string }) =>
    api.post("/reviews", body).then(data),
  admin: (params: { status?: string; rating?: string; date?: string }) =>
    api.get("/reviews/admin", { params }).then(data<Review[]>),
  status: (id: string, status: ReviewStatus) =>
    api.patch(`/reviews/admin/${id}/status`, { status }).then(data<Review>),
  respond: (id: string, response: string) =>
    api.put(`/reviews/admin/${id}/response`, { response }).then(data<Review>),
  remove: (id: string) => api.delete(`/reviews/admin/${id}`).then(data),
};
