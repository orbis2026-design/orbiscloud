"use client";

import type { ReactNode } from "react";
import Link, { type LinkProps } from "next/link";
import React from "react";
import { useRouteLoader } from "@/components/route-loading";

type Props = LinkProps &
  React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    children: ReactNode;
    className?: string;
    disabled?: boolean;
  };

export function SmartLink({ disabled, onClick, ...props }: Props) {
  const { setLoading } = useRouteLoader();
  return (
    <Link
      {...props}
      onClick={(e) => {
        if (disabled) {
          e.preventDefault();
          return;
        }
        setLoading(true);
        onClick?.(e);
      }}
    />
  );
}