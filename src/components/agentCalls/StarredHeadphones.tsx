/** The voice agent's mark: headphones with two small stars. */
export default function StarredHeadphones({
  className,
}: {
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 31 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path
        transform="translate(-1 4) scale(.86)"
        d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"
      />
      <g fill="currentColor" stroke="none">
        <path d="M23 .5 24.4 4.1 28 5.5 24.4 6.9 23 10.5 21.6 6.9 18 5.5 21.6 4.1Z" />
        <path d="M28 10.2 28.8 12.2 30.8 13 28.8 13.8 28 15.8 27.2 13.8 25.2 13 27.2 12.2Z" />
      </g>
    </svg>
  );
}
