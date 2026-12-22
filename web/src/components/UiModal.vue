<script setup lang="ts">
import { ref } from "vue";
import { X } from "lucide-vue-next";
import { useDialog } from "../composables/useDialog";

defineProps<{ title: string; closeLabel?: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const panel = ref<HTMLElement | null>(null);
useDialog(panel, () => emit("close"));
</script>

<template>
  <Teleport to="body">
    <div class="modal-fundo" @click.self="emit('close')">
      <div ref="panel" class="modal" :class="{ 'modal-largo': wide }" role="dialog" aria-modal="true" :aria-label="title">
        <header class="modal-topo">
          <h2>{{ title }}</h2>
          <button type="button" class="btn-icone" :aria-label="closeLabel ?? 'Close'" @click="emit('close')">
            <X :size="16" aria-hidden="true" />
          </button>
        </header>
        <div class="modal-corpo">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
