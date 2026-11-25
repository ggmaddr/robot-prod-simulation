export function ProductArt({
  product,
  size = 36,
  label,
}: {
  product: string
  size?: number
  label?: string
}) {
  return (
    <img
      className="product-art"
      src={'/products/' + product + '.png'}
      width={size}
      height={size}
      alt={label ?? ''}
      title={label}
      draggable={false}
    />
  )
}
