import { ArrowRight, Briefcase, MapPin, ShieldCheck, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card } from '@/components/ui';
import { resolveMediaUrl } from '@/config/env';
import type { PublicMaster } from '@/types';

function getInitials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function MasterCard({ master }: { master: PublicMaster }) {
  const visibleDistricts = master.districts.slice(0, 2);
  const extraDistrictsCount = Math.max(0, master.districts.length - visibleDistricts.length);
  const visibleCategories = master.categories.slice(0, 3);

  return (
    <Card interactive className="flex h-full flex-col gap-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {resolveMediaUrl(master.user.avatarUrl) ? (
            <img
              src={resolveMediaUrl(master.user.avatarUrl) ?? undefined}
              alt={master.user.fullName}
              className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-100 text-base font-extrabold text-primary-700">
              {getInitials(master.user.fullName) || 'U'}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-base font-bold text-slate-900">
                {master.user.fullName}
              </h3>
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-primary-600"
                aria-label="Tasdiqlangan usta"
              />
            </div>

            <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {master.ratingCount > 0 ? master.ratingAvg.toFixed(1) : 'Yangi'}
                {master.ratingCount > 0 && (
                  <span className="font-normal text-slate-500">({master.ratingCount})</span>
                )}
              </span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                {master.experienceYears} yil
              </span>
            </div>
          </div>
        </div>

        <Badge variant={master.isAvailable ? 'success' : 'neutral'} dot>
          {master.isAvailable ? 'Bo‘sh' : 'Band'}
        </Badge>
      </div>

      {/* Categories */}
      {visibleCategories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visibleCategories.map((category) => (
            <Badge key={category.id} variant="primary">
              {category.name}
            </Badge>
          ))}
        </div>
      )}

      {/* Bio */}
      <p className="line-clamp-2 flex-1 text-sm text-slate-600 leading-relaxed">
        {master.bio || 'Tasdiqlangan va tajribali mutaxassis. Buyurtma qoldiring va tezda javob oling.'}
      </p>

      {/* Districts */}
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate">
          {master.region && master.region.name + ', '}
          {visibleDistricts.length > 0
            ? `${visibleDistricts.join(', ')}${extraDistrictsCount > 0 ? ` +${extraDistrictsCount}` : ''}`
            : 'Tuman ko‘rsatilmagan'}
        </span>
      </div>

      {/* Action */}
      <Link to={`/masters/${master.id}`} className="mt-auto">
        <Button
          variant="secondary"
          fullWidth
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Profilni ko‘rish
        </Button>
      </Link>
    </Card>
  );
}
