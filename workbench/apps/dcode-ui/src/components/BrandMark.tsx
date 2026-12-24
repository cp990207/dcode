import type { JSX, SVGProps } from "react";

export interface BrandMarkProps extends Omit<SVGProps<SVGSVGElement>, "size"> {
  size?: number;
}

export function BrandMark({ size = 32, ...rest }: BrandMarkProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="currentColor"
      role="img"
      aria-label="dcode"
      focusable="false"
      {...rest}
    >
      <path
        fillRule="evenodd"
        d="M44 4H55V37A23 23 0 1 1 44 17.38Z M45 37A13 13 0 1 0 19 37A13 13 0 1 0 45 37Z"
      />
      <path d="M27 31L30 28L40 37L30 46L27 43L34 37Z" />
    </svg>
  );
}
