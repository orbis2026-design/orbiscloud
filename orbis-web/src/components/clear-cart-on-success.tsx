"use client";

import { useEffect, useRef } from "react";
import { clearCartAction } from "@/app/cart/actions";

export function ClearCartOnSuccess() {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    void clearCartAction();
  }, []);

  return null;
}
