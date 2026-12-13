<script setup lang="ts">
import { ref } from "vue";

export interface MenuItem {
  id: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
}

defineProps<{ items: MenuItem[]; label: string; compact?: boolean }>();
const emit = defineEmits<{ select: [id: string] }>();
const open = ref(false);

function choose(item: MenuItem): void {
  if (item.disabled) return;
  open.value = false;
  emit("select", item.id);
}
</script>

<template>
  <div class="menu-proprio" @keydown.esc="open = false">
    <button
      type="button"
      class="btn btn-vazado menu-botao"
      :class="{ 'btn-pequeno': compact }"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="label"
      @click.stop="open = !open"
    >
      <span aria-hidden="true">…</span>
    </button>
    <div v-if="open" class="menu-fundo" aria-hidden="true" @click.stop="open = false" />
    <div v-if="open" class="menu-lista" role="menu" :aria-label="label" @click.stop>
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        role="menuitem"
        :class="{ perigo: item.danger }"
        :disabled="item.disabled"
        @click="choose(item)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>
