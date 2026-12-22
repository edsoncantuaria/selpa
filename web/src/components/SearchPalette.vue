<script setup lang="ts">
import { computed, onMounted, ref, type Component } from "vue";
import { ClipboardList, Package, Search, X } from "lucide-vue-next";
import type { Order, Product } from "../api";
import type { Messages } from "../i18n";

type Area = "catalog" | "orders" | "mcp" | "store";

const props = defineProps<{
  t: Messages;
  areas: { id: Area; label: string }[];
  icons: Record<Area, Component>;
  products: Product[];
  orders: Order[];
  formatMoney: (cents: number) => string;
  statusLabel: (status: string) => string;
}>();
const emit = defineEmits<{ area: [id: Area]; product: [product: Product]; order: [order: Order]; close: [] }>();
const query = ref("");
const input = ref<HTMLInputElement | null>(null);
onMounted(() => input.value?.focus());

const normalizedQuery = computed(() => query.value.trim().toLowerCase());
const searchAreas = computed(() => {
  const q = normalizedQuery.value;
  if (!q) return props.areas;
  return props.areas.filter((a) => a.label.toLowerCase().includes(q));
});
const searchProducts = computed(() => {
  const q = normalizedQuery.value;
  if (!q) return [];
  return props.products
    .filter((p) => `${p.name} ${p.sku} ${p.category ?? ""}`.toLowerCase().includes(q))
    .slice(0, 6);
});
const searchOrders = computed(() => {
  const q = normalizedQuery.value;
  if (!q) return [];
  return props.orders
    .filter((o) => `${o.code} ${o.customerName} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(q))
    .slice(0, 6);
});
const hasSearchResults = computed(
  () => searchAreas.value.length > 0 || searchProducts.value.length > 0 || searchOrders.value.length > 0,
);

</script>

<template>
  <Teleport to="body">
    <div class="search-fundo" @click.self="emit('close')">
      <div class="search-caixa" role="dialog" aria-modal="true" :aria-label="t.searchOpen">
        <div class="search-topo">
          <Search :size="17" aria-hidden="true" />
          <input
            ref="input"
            v-model="query"
            type="text"
            :placeholder="t.searchPlaceholderGlobal"
            :aria-label="t.searchPlaceholderGlobal"
            @keydown.esc="emit('close')"
          />
          <button type="button" class="btn-icone" :aria-label="t.close" @click="emit('close')">
            <X :size="15" aria-hidden="true" />
          </button>
        </div>
        <div class="search-corpo">
          <div v-if="!hasSearchResults" class="search-vazio">{{ t.searchEmpty }}</div>
          <template v-else>
            <div v-if="searchAreas.length" class="search-grupo">
              <h3>{{ t.searchSections }}</h3>
              <button v-for="item in searchAreas" :key="item.id" type="button" class="search-item" @click="emit('area', item.id)">
                <component :is="icons[item.id]" :size="15" aria-hidden="true" />
                <span>{{ item.label }}</span>
              </button>
            </div>
            <div v-if="searchProducts.length" class="search-grupo">
              <h3>{{ t.searchProducts }}</h3>
              <button v-for="p in searchProducts" :key="p.id" type="button" class="search-item" @click="emit('product', p)">
                <Package :size="15" aria-hidden="true" />
                <span>{{ p.name }}</span>
                <small>{{ p.sku }} · {{ formatMoney(p.priceCents) }}</small>
              </button>
            </div>
            <div v-if="searchOrders.length" class="search-grupo">
              <h3>{{ t.searchOrders }}</h3>
              <button v-for="o in searchOrders" :key="o.id" type="button" class="search-item" @click="emit('order', o)">
                <ClipboardList :size="15" aria-hidden="true" />
                <span>{{ o.code }} · {{ o.customerName }}</span>
                <small>{{ statusLabel(o.status) }}</small>
              </button>
            </div>
          </template>
        </div>
        <div class="search-rodape">{{ t.searchHint }}</div>
      </div>
    </div>
  </Teleport>
</template>
