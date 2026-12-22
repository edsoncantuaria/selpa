<script setup lang="ts">
import { Check } from "lucide-vue-next";

defineProps<{ modelValue: boolean; label?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button
    type="button"
    class="check-proprio"
    role="checkbox"
    :aria-checked="modelValue"
    :aria-label="label"
    :disabled="disabled"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="check-caixa" :class="{ marcado: modelValue }">
      <Check v-if="modelValue" :size="13" :stroke-width="2.6" />
    </span>
    <span class="check-rotulo"><slot /></span>
  </button>
</template>
