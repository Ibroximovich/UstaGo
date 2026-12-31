export type UserRole = 'CLIENT' | 'MASTER' | 'ADMIN';
export type AccountMode = Exclude<UserRole, 'ADMIN'>;
export type VerificationStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'BLOCKED';
export type PreferredTime = 'NOW' | 'TODAY' | 'TOMORROW';
export type OrderStatus = 'OPEN' | 'MATCHED' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface Category {
  problems?: { title: string; requiresDescription: boolean }[];
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  isActive?: boolean;
}

export interface MasterProfile {
  regionCode?: string | null;
  region?: { name: string } | null;
  serviceAreas?: { districtCode: string }[];
  id: string;
  userId: string;
  bio: string | null;
  experienceYears: number;
  districts: string[];
  portfolioImages: string[];
  isAvailable: boolean;
  verificationStatus: VerificationStatus;
  submittedAt: string | null;
  moderationReason: string | null;
  revision: number;
  ratingAvg: number;
  ratingCount: number;
  categories: Category[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  role: UserRole;
  telegramId: string | null;
  phoneVerifiedAt: string | null;
  phoneVerificationMethod: 'TELEGRAM_CONTACT' | null;
  preferredMode: AccountMode | null;
  isActive: boolean;
  masterProfile: MasterProfile | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[] | unknown;
  };
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RegisterRequest {
  fullName: string;
  phone: string;
  password: string;
  role: 'CLIENT' | 'MASTER';
}

export interface LoginRequest {
  phone: string;
  password: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface PublicUserSummary {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
}

export interface PublicMaster {
  regionCode?: string | null;
  region?: { name: string } | null;
  serviceAreas?: { districtCode: string }[];
  id: string;
  bio: string | null;
  experienceYears: number;
  districts: string[];
  portfolioImages: string[];
  isAvailable: boolean;
  verificationStatus: VerificationStatus;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
  user: PublicUserSummary;
  categories: Category[];
}

export interface ReviewItem {
  id: string;
  orderId?: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  client: PublicUserSummary;
  order?: {
    id: string;
    title: string;
    category: Pick<Category, 'id' | 'name' | 'slug'>;
  };
}

export interface PublicMasterDetail extends PublicMaster {
  completedCount: number;
  reviews: ReviewItem[];
}

export interface MasterReviewsResponse {
  master: {
    id: string;
    ratingAvg: number;
    ratingCount: number;
  };
  items: ReviewItem[];
  pagination: PaginationMeta;
}

export interface ListMastersParams {
  categoryId?: string;
  categorySlug?: string;
  regionCode?: string;
  districtCode?: string;
  isAvailable?: boolean;
  minRating?: number;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MasterSummary {
  id: string;
  bio: string | null;
  experienceYears: number;
  districts: string[];
  isAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  user: PublicUserSummary;
}

export interface OfferSummary {
  id: string;
  orderId?: string;
  masterId?: string;
  proposedPrice: number;
  estimatedArrival: string;
  scheduledAt?: string | null;
  comment?: string | null;
  status: OfferStatus;
  createdAt: string;
  master?: MasterSummary;
}

export interface OrderClientSummary {
  id: string;
  fullName: string;
  phone?: string;
}

export type OrderType = 'BROADCAST' | 'DIRECT';
export type DirectAction = 'DECLINE' | 'REJECT' | 'BROADCAST' | 'CANCEL';
export type WorkAction = 'WORKING' | 'REQUEST' | 'OBJECT' | 'CONTINUE' | 'NO_SHOW' | 'UNABLE' | 'RESTART';
export type ComplaintReason = 'NO_SHOW' | 'QUALITY' | 'PRICE' | 'CLIENT_ISSUE' | 'CONDUCT' | 'OTHER';
export interface ComplaintItem {
  id: string;
  orderId: string;
  client: string;
  master: string;
  fromClient: boolean;
  reason: ComplaintReason;
  comment?: string | null;
  createdAt: string;
  status: 'OPEN' | 'RESOLVED';
  adminNote?: string | null;
  resolvedAt?: string | null;
}

export interface OrderItem {
  landmark?: string | null;
  requestedAt?: string | null;
  scheduledAt?: string | null;
  workRevision?: number;
  promptAt?: string | null;
  followUps?: number;
  shareLocation?: boolean;
  shareContact?: boolean;
  area?: { region: { name: string } } | null;
  address?: string | null;
  finishRequestedAt?: string | null;
  continuedAt?: string | null;
  objectedAt?: string | null;
  workStop?: 'NO_SHOW' | 'UNABLE' | null;
  completedAt?: string | null;
  completionMode?: 'AUTO' | 'CLIENT' | null;
  hasOpenComplaint?: boolean;
  myOpenComplaint?: boolean;
  review?: { id: string } | null;
  restartedAs?: { id: string } | null;
  type: OrderType;
  directResult?: 'MASTER_DECLINED' | 'CLIENT_DECLINED' | 'WITHDRAWN' | null;
  selectedMasterPhone?: string;
  id: string;
  clientId?: string;
  categoryId?: string;
  title: string;
  description?: string;
  images?: string[];
  district: string;
  distanceKm?: number | null;
  locationLat?: number | null;
  locationLng?: number | null;
  preferredTime: PreferredTime;
  status: OrderStatus;
  maxOffers: number;
  offersCount: number;
  selectedOfferId?: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt?: string;
  category: Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;
  client?: OrderClientSummary;
  selectedOffer?: OfferSummary | null;
  offers?: OfferSummary[];
  myOffer?: OfferSummary | null;
}

export interface MyOfferItem {
  id: string;
  orderId: string;
  proposedPrice: number;
  estimatedArrival: string;
  scheduledAt?: string | null;
  comment: string | null;
  status: OfferStatus;
  createdAt: string;
  order: {
    type: OrderType;
    id: string;
    title: string;
    district: string;
    preferredTime: PreferredTime;
    status: OrderStatus;
    expiresAt: string;
    selectedOfferId: string | null;
    category: Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;
    client: OrderClientSummary;
  };
}

export interface CreateOrderRequest {
  type?: OrderType;
  targetMasterId?: string;
  requestId: string;
  categoryId: string;
  title: string;
  description: string;
  regionCode: string;
  districtCode: string;
  address?: string;
  requestedAt?: string;
  locationLat?: number;
  locationLng?: number;
  preferredTime: PreferredTime;
  expiresInHours?: number;
}

export interface CreateOfferRequest {
  sharePhone: boolean;
  proposedPrice: number;
  arrivalMinutes?: number;
  scheduledAt?: string;
  comment?: string;
}

export interface UpdateMasterProfileRequest {
  fullName?: string;
  avatarUrl?: string | null;
  bio?: string | null;
  experienceYears?: number | null;
  regionCode?: string;
  districtCodes?: string[];
  portfolioImages?: string[];
  categoryIds?: string[];
}

export interface CreateReviewRequest {
  orderId: string;
  rating: number;
  comment?: string;
}

export interface OwnMasterProfile extends MasterProfile {
  experienceProvided: boolean;
  completedCount?: number;
  reviews?: ReviewItem[];
  user: {
    id: string;
    fullName: string;
    phone: string;
    avatarUrl: string | null;
    role: UserRole;
    telegramId: string | null;
    phoneVerifiedAt: string | null;
    isActive: boolean;
  };
}

export interface CreateCategoryRequest {
  name: string;
  slug: string;
  icon?: string | null;
}

export interface AdminStats {
  usersCount: number;
  mastersByStatus: Record<VerificationStatus, number>;
  ordersByStatus: Record<OrderStatus, number>;
  reviewsCount: number;
}

export type Decision = 'APPROVED' | 'REJECTED' | 'BLOCKED' | 'UNBLOCKED';
export interface AdminMasterItem extends OwnMasterProfile {
  overdue: boolean;
  decisions: {id: string; action: Decision; previousStatus: VerificationStatus; newStatus: VerificationStatus;
    reason: string | null; createdAt: string; admin: { fullName: string } }[];
  offersCount: number;
  reviewsCount: number;
}

export interface AdminOrderItem {
  attention?: 'WAITING' | 'DELIVERY' | null;
  area?: { region: { name: string } } | null;
  address?: string | null;
  type: OrderType;
  id: string;
  title: string;
  district: string;
  preferredTime: PreferredTime;
  status: OrderStatus;
  maxOffers: number;
  offersCount: number;
  selectedOfferId: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  category: Pick<Category, 'id' | 'name' | 'slug'>;
  client: {
    id: string;
    fullName: string;
    phone: string;
    isActive: boolean;
  };
  selectedOffer: {
    id: string;
    proposedPrice: number;
    status: OfferStatus;
    master: {
      id: string;
      user: {
        id: string;
        fullName: string;
        phone: string;
      };
    };
  } | null;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  phone: string;
  phoneVerified: boolean;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  masterProfile: { verificationStatus: VerificationStatus } | null;
  ordersCount: number;
}

export interface AdminUserStatusResponse {
  id: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  updatedAt: string;
}
