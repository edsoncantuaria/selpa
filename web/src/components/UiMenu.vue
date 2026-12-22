<script setup lang="ts">
import { ref } from "vue";
import { Ellipsis } from "lucide-vue-next";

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

function onEsc(event: KeyboardEvent): void {
  if (!open.value) return;
  event.preventDefault();
  open.value = false;
}
</script>

<template>
  <div class="menu-proprio" @keydown.esc="onEsc">
    <button
      type="button"
      class="btn btn-vazado menu-botao btn-icone"
      :class="{ 'btn-pequeno': compact }"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="label"
      @click.stop="open = !open"
    >
      <Ellipsis :size="16" aria-hidden="true" />
    </button>
    <div v-if="open" class="menu-fundo" aria-hidden="true" @click.stop="open = false" />
    <Transition name="origin">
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
    </Transition>
  </div>
</template>
