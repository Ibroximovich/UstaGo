import { Prisma } from '@prisma/client';

export const DEFAULT_TTL_HOURS = { NOW: 4, TODAY: 12, TOMORROW: 24 };

const RADIUS_KM = 50;
const EARTH_KM = 6371;
const districtKey = (text: Prisma.Sql) =>
  Prisma.sql`lower(btrim(regexp_replace(${text}, '[[:space:]]+', ' ', 'g')))`;

type Scope = ({ userId: string; orderId?: string } | { orderId: string; userId?: never }) &
  { categoryId?: string; district?: string; regionCode?: string; districtCode?: string };

// The same query authorizes the feed, open photos and bids. Only distances leave this query.
// Haversine uses radians and a clamped intermediate for antipodal points.
export function matchingOpenOrders({ userId, orderId, categoryId, district, regionCode, districtCode }: Scope) {
  const area = districtKey(Prisma.sql`o.district`);
  return Prisma.sql`
    SELECT o.id, o.preferred_time, o.created_at, geo.km, mp.user_id
    FROM master_profiles mp
    JOIN users u ON u.id = mp.user_id
    JOIN master_categories mc ON mc.master_profile_id = mp.id
    JOIN categories c ON c.id = mc.category_id
    JOIN orders o ON o.category_id = c.id
    JOIN master_service_areas msa ON msa.master_id=mp.id AND msa.region_code=o.region_code
      AND msa.district_code=o.district_code
    CROSS JOIN LATERAL (
      SELECT CASE WHEN mp.location_lat IS NOT NULL AND mp.location_lng IS NOT NULL
                       AND o.location_lat IS NOT NULL AND o.location_lng IS NOT NULL
        THEN 2.0 * ${EARTH_KM} * asin(sqrt(least(1.0,
          power(sin(radians(o.location_lat - mp.location_lat) / 2), 2) +
          cos(radians(mp.location_lat)) * cos(radians(o.location_lat)) *
          power(sin(radians(o.location_lng - mp.location_lng) / 2), 2)
        ))) END AS km
    ) geo
    WHERE u.is_active AND mp.is_available
      AND (o.type='BROADCAST' OR (o.target_master_id=mp.id AND o.direct_result IS NULL))
      AND o.previous_master_id IS DISTINCT FROM mp.id
      AND NOT (mp.id = ANY(o.excluded_master_ids))
      ${userId ? Prisma.sql`AND u.id = ${userId}::uuid` : Prisma.sql`AND u.telegram_id IS NOT NULL`}
      AND mp.verification_status = 'APPROVED' AND c.is_active
      AND o.client_id <> u.id AND o.status = 'OPEN' AND o.expires_at > (statement_timestamp() AT TIME ZONE 'UTC')
      ${orderId ? Prisma.sql`AND o.id = ${orderId}::uuid` : Prisma.empty}
      ${categoryId ? Prisma.sql`AND c.id = ${categoryId}::uuid` : Prisma.empty}
      ${district ? Prisma.sql`AND ${area} = ${districtKey(Prisma.sql`${district}::text`)}` : Prisma.empty}
      ${regionCode ? Prisma.sql`AND o.region_code=${regionCode}` : Prisma.empty}
      ${districtCode ? Prisma.sql`AND o.district_code=${districtCode}` : Prisma.empty}
      AND (geo.km IS NULL OR geo.km <= ${RADIUS_KM} + 1e-9)
  `;
}

export async function matchesOpenOrder(db: Prisma.TransactionClient, userId: string, orderId: string) {
  const [result] = await db.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (${matchingOpenOrders({ userId, orderId })}) AS allowed
  `;
  return result.allowed;
}
