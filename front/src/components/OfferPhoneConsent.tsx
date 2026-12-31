export function OfferPhoneConsent() {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
      <input type="checkbox" name="sharePhone" required className="h-5 w-5 shrink-0 accent-primary-600" />
      Taklifim tanlansa, ish davomida telefon raqamimni shu mijozga ko‘rsatishga roziman.
    </label>
  );
}
