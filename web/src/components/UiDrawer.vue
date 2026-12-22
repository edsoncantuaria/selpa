<script setup lang="ts">
import { ref } from "vue";
import { X } from "lucide-vue-next";
import { useDialog } from "../composables/useDialog";

defineProps<{ title: string; subtitle?: string; closeLabel?: string }>();
const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
useDialog(panel, () => emit("close"));
</script>

<template>
  <Teleport to="body">
    <div class="drawer-fundo" @click.self="emit('close')">
      <aside ref="panel" class="drawer" role="dialog" aria-modal="true" :aria-label="title">
        <header class="drawer-topo">
          <div>
            <h2>{{ title }}</h2>
            <p v-if="subtitle" class="drawer-sub">{{ subtitle }}</p>
          </div>
          <button type="button" class="btn-icone" :aria-label="closeLabel ?? 'Close'" @click="emit('close')">
            <X :size="16" aria-hidden="true" />
          </button>
        </header>
        <div class="drawer-corpo">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="drawer-rodape">
          <slot name="footer" />
        </footer>
      </aside>
    </div>
  </Teleport>
</template>
