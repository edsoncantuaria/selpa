<script setup lang="ts">
import { computed, ref } from "vue";
import { Check, ChevronDown } from "lucide-vue-next";

export interface SelectOption { value: string; label: string }
const props = defineProps<{ modelValue: string; options: SelectOption[]; label: string; compact?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const open = ref(false);
const current = computed(() => props.options.find((o) => o.value === props.modelValue)?.label ?? props.label);

function choose(value: string): void {
  emit("update:modelValue", value);
  open.value = false;
}

function onEsc(event: KeyboardEvent): void {
  if (!open.value) return;
  event.preventDefault();
  open.value = false;
}
</script>

<template>
  <div class="select-proprio" :class="{ 'select-compacto': compact }" @keydown.esc="onEsc">
    <button
      type="button"
      class="select-botao"
      :aria-expanded="open"
      aria-haspopup="listbox"
      :aria-label="label"
      @click.stop="open = !open"
    >
      <span class="select-valor">{{ current }}</span>
      <ChevronDown :size="14" class="seta" :class="{ aberta: open }" aria-hidden="true" />
    </button>
    <div v-if="open" class="menu-fundo" aria-hidden="true" @click.stop="open = false" />
    <Transition name="origin">
      <div v-if="open" class="select-lista" role="listbox" :aria-label="label" @click.stop>
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="option.value === modelValue"
          @click="choose(option.value)"
        >
          <span>{{ option.label }}</span>
          <Check v-if="option.value === modelValue" :size="13" aria-hidden="true" />
        </button>
      </div>
    </Transition>
  </div>
</template>
