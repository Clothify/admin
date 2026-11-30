"use client";
import * as React from "react";
import ModalBase from "./ModalBase";

export default function PhotoLightbox({ open, src, onClose }: { open: boolean; src: string; onClose: () => void }) {
  return (
    <ModalBase open={open} onClose={onClose} width={1100} z={200} ariaLabel="Document preview">
      <div className="max-h-[calc(100dvh-2rem)] overflow-auto px-5 pb-5 pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="Enlarged document" className="mx-auto max-h-[calc(100dvh-7rem)] max-w-full object-contain" />
      </div>
    </ModalBase>
  );
}
