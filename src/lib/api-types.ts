import type { BaleProduct, DestinationRegion, ShippingMethod } from "./catalog";

export type OrderStatus =
  | "pending_payment"
  | "paid_awaiting_video"
  | "video_ready"
  | "approved_to_ship"
  | "shipped"
  | "cancelled";

export interface CheckoutRequestBody {
  productSlug: string;
  quantity: number;
  shippingMethod: ShippingMethod;
  destinationRegion: DestinationRegion;
  destinationCountry?: string;
  expectedTotalUsd?: number;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  companyName?: string;
  shippingAddress: string;
  notes?: string;
}

export interface CheckoutConflictBody {
  error: string;
  code: "PRICE_CHANGED" | "INSUFFICIENT_STOCK" | "PRODUCT_INACTIVE";
  expectedTotalUsd?: number;
  currentTotalUsd?: number;
  availableStock?: number;
  updatedProduct?: BaleProduct;
}

export interface CheckoutResponseBody {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  provider: "mock" | "oceanpayment";
  amountUsd: number;
  approvalToken: string;
  approvalUrl: string;
  paymentRedirectUrl: string;
  gatewayActionUrl?: string;
  gatewayFormFields?: Record<string, string>;
  emailSent: boolean;
  storageMode: "d1" | "fallback";
}

export interface BulkInquiryRequestBody {
  contactName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  destinationCountry: string;
  targetWeightKg: number;
  categoryFocus: "hoodies" | "trousers" | "mixed";
  shippingPreference: ShippingMethod | "both";
  priorTrialOrderNumber?: string;
  notes?: string;
}

export interface BulkInquiryResponseBody {
  id: string;
  receivedAt: string;
  estimatedCreditUsd: number;
  emailSent: boolean;
  storageMode: "d1" | "fallback";
}

export interface ApprovalPortalPayload {
  token: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  productTitle: string;
  skuCode: string;
  weightKg: number;
  quantity: number;
  shippingMethod: ShippingMethod;
  destinationRegion: DestinationRegion;
  totalUsd: number;
  buyerName: string;
  buyerWhatsapp: string;
  videoUrl: string | null;
  videoPosterUrl: string;
  videoNotes: string | null;
  lotScaleWeightKg: number | null;
  pieceCountVerified: number | null;
  approvedAt: string | null;
  approvedIp: string | null;
  approvedUserAgent: string | null;
  createdAt: string;
}

export interface ApprovalConfirmResponse {
  token: string;
  orderNumber: string;
  approvedAt: string;
  approvedIp: string;
  approvedUserAgent: string;
  orderStatus: OrderStatus;
  emailSent: boolean;
}

export interface AdminUploadUrlRequest {
  orderId: string;
  filename: string;
  contentType: string;
  fileSizeBytes?: number;
}

export interface AdminUploadUrlResponse {
  uploadUrl: string | null;
  objectKey: string;
  expiresInSeconds: number;
  configured: boolean;
  message?: string;
}
