<script setup lang="ts">
import { Minus, Plus } from "lucide-vue-next";

const props = withDefaults(defineProps<{ modelValue: number; min?: number; max?: number; label: string }>(), {
  min: 0,
  max: 1_000_000,
});
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

function clamp(value: number): number {
  const n = Number.isFinite(value) ? Math.round(value) : props.min;
  return Math.max(props.min, Math.min(props.max, n));
}
function set(value: number): void {
  emit("update:modelValue", clamp(value));
}
function onInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value.replace(/[^\d]/g, "");
  set(raw === "" ? props.min : Number(raw));
}
function step(delta: number): void {
  set(props.modelValue + delta);
}
</script>

<template>
  <div class="numero-proprio">
    <button type="button" class="numero-passo" :aria-label="`${label} -`" :disabled="modelValue <= min" @click="step(-1)">
      <Minus :size="14" />
    </button>
    <input
      class="numero-campo num"
      type="text"
      inputmode="numeric"
      :aria-label="label"
      :value="String(modelValue)"
      @input="onInput"
    />
    <button type="button" class="numero-passo" :aria-label="`${label} +`" :disabled="modelValue >= max" @click="step(1)">
      <Plus :size="14" />
    </button>
  </div>
</template>
