import Image from "next/image";

// logo.png has a dark-green body (light surfaces); logo-light.png has a mint body (dark surfaces).
export default function Logo({ size, onDark = false, priority = false }: { size: number; onDark?: boolean; priority?: boolean }) {
  const w = Math.round((size * 418) / 478);
  const alt = "Artience Toyo Ink";
  if (onDark) return <Image src="/logo-light.png" alt={alt} width={w} height={size} priority={priority} />;
  return (
    <>
      <Image src="/logo.png" alt={alt} width={w} height={size} priority={priority} className="dark:hidden" />
      <Image src="/logo-light.png" alt={alt} width={w} height={size} priority={priority} className="hidden dark:block" />
    </>
  );
}
