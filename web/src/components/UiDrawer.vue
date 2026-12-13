<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";

defineProps<{ title: string; subtitle?: string; closeLabel?: string }>();
const emit = defineEmits<{ close: [] }>();

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("close");
}
onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="drawer-fundo" @click.self="emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" :aria-label="title">
      <header class="drawer-topo">
        <div>
          <h2>{{ title }}</h2>
          <p v-if="subtitle" class="drawer-sub">{{ subtitle }}</p>
        </div>
        <button type="button" class="btn-icone" :aria-label="closeLabel ?? 'Fechar'" @click="emit('close')">×</button>
      </header>
      <div class="drawer-corpo">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="drawer-rodape">
        <slot name="footer" />
      </footer>
    </aside>
  </div>
</template>
