<script setup lang="ts">
import { computed, ref } from "vue";

export interface SelectOption { value: string; label: string }
const props = defineProps<{ modelValue: string; options: SelectOption[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const open = ref(false);
const current = computed(() => props.options.find((o) => o.value === props.modelValue)?.label ?? props.label);
function choose(value: string): void { emit("update:modelValue", value); open.value = false; }
</script>

<template>
  <div class="select-proprio" @keydown.esc="open = false">
    <button type="button" class="select-botao" :aria-expanded="open" aria-haspopup="listbox" @click.stop="open = !open">
      <span>{{ current }}</span><span aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="menu-fundo" aria-hidden="true" @click.stop="open = false" />
    <div v-if="open" class="select-lista" role="listbox" :aria-label="label" @click.stop>
      <button
        v-for="option in options" :key="option.value" type="button" role="option"
        :aria-selected="option.value === modelValue" @click="choose(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>
