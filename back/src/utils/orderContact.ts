import { OfferStatus, OrderStatus, VerificationStatus } from '@prisma/client';

export const contactMasterSelect = {
  id: true,
  verificationStatus: true,
  user: { select: { isActive: true } },
} as const;

// An old acceptance alone is not permission to see current contact details.
export function canSeeOrderContact(
  master: { verificationStatus: VerificationStatus; user: { isActive: boolean } },
  order: { status: OrderStatus; selectedOfferId: string | null; shareContact: boolean; shareLocation: boolean; workStop: string | null },
  ownOffer: { id: string; status: OfferStatus } | undefined,
): boolean {
  return order.shareContact && order.shareLocation && !order.workStop && master.user.isActive &&
    master.verificationStatus === VerificationStatus.APPROVED &&
    order.status === OrderStatus.MATCHED &&
    ownOffer?.status === OfferStatus.ACCEPTED &&
    order.selectedOfferId === ownOffer.id;
}
