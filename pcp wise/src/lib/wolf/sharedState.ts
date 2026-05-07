import { useSyncExternalStore } from "react";

let torque: number | null = null;
let statorMaterial: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setSharedTorque(value: number | null) {
  torque = value;
  emit();
}

export function setSharedStatorMaterial(value: string | null) {
  statorMaterial = value;
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSharedTorque(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => torque,
    () => torque,
  );
}

export function useSharedStatorMaterial(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => statorMaterial,
    () => statorMaterial,
  );
}
