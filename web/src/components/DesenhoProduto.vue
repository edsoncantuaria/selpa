<script setup lang="ts">
// Desenho em linha de cada produto de exemplo da prateleira da landing.
// Traço único herda a cor via currentColor; detalhes de acento usam a cor --tag.
defineProps<{ sku: string }>();
</script>

<template>
  <svg viewBox="0 0 120 96" role="img" :aria-label="sku" focusable="false">
    <g v-if="sku === 'CAF-500'" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M37 35 L44 25 H76 L83 35" />
      <path d="M41 30 H79" />
      <path d="M37 35 V63 a7 7 0 0 0 7 7 H76 a7 7 0 0 0 7 -7 V35" />
      <path d="M51 51 c4 -5 12 -5 16 0 c-4 5 -12 5 -16 0 Z" />
      <path d="M58 47 c-1 3 -1 5 0 8" />
    </g>
    <g v-else-if="sku === 'CAN-01'" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M42 40 H76 V63 a9 9 0 0 1 -9 9 H51 a9 9 0 0 1 -9 -9 Z" />
      <path d="M76 46 h5 a8 8 0 0 1 0 16 h-5" />
      <path d="M52 32 c3 -3 -3 -6 0 -10" />
      <path d="M63 32 c3 -3 -3 -6 0 -10" />
    </g>
    <g v-else-if="sku === 'CAD-A5'" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <rect x="42" y="26" width="38" height="48" rx="5" />
      <circle cx="40" cy="35" r="3" />
      <circle cx="40" cy="43" r="3" />
      <circle cx="40" cy="51" r="3" />
      <circle cx="40" cy="59" r="3" />
      <circle cx="40" cy="67" r="3" />
      <path d="M52 40 H70" />
      <path d="M52 50 H70" />
      <path d="M52 60 H64" />
    </g>
    <g v-else fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M60 38 V46" />
      <rect x="45" y="46" width="30" height="26" rx="5" />
      <path d="M51 46 c0 -4 4 -4 4 0" />
      <path d="M60 20 c6 7 6 12 0 16 c-6 -4 -6 -9 0 -16 Z" fill="var(--tag)" stroke="none" />
    </g>
  </svg>
</template>
