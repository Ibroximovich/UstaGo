import './BrandLogo.css';

export function BrandLogo({ decorative = false }: { decorative?: boolean }) {
  return (
    <span className="brand-logo">
      <img src="/brand/ustago-v1/logo.svg" width={885} height={256} alt={decorative ? '' : 'UstaGo'} />
      <img src="/brand/ustago-v1/mark.svg" width={256} height={256} alt={decorative ? '' : 'UstaGo'} />
    </span>
  );
}
