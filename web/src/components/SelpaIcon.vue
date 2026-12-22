<script setup lang="ts">
import { NotebookTabs } from "lucide-vue-next";

withDefaults(defineProps<{ size?: number }>(), { size: 28 });
</script>

<template>
  <span class="selpa-icon" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <NotebookTabs :size="Math.round(size * 0.64)" :stroke-width="1.8" />
  </span>
</template>
