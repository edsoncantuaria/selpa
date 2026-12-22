<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { X } from "lucide-vue-next";
import { api, money, parseMoney, type Category, type NotifyFn, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiDrawer from "./UiDrawer.vue";
import UiMenu, { type MenuItem } from "./UiMenu.vue";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";
import UiCheck from "./UiCheck.vue";
import UiNumber from "./UiNumber.vue";
import PhotoField from "./PhotoField.vue";

export type CatalogView = "all" | "low" | "out" | "inactive";

const props = defineProps<{
  t: Messages;
  locale: Locale;
  store: StoreInfo;
  notify: NotifyFn;
  view: CatalogView;
  search: string;
}>();
const emit = defineEmits<{
  "update:search": [value: string];
  "update:view": [value: CatalogView];
  changed: [];
}>();

const products = ref<Product[]>([]);
const categories = ref<Category[]>([]);
const selectedCategory = ref("");
const loading = ref(true);
const error = ref("");
const editing = ref<Product | null>(null);
const showForm = ref(false);
const showCategory = ref(false);
const confirmRemove = ref<Product | null>(null);
const form = reactive({ sku: "", name: "", description: "", price: "", stock: 0, categoryId: "", photo: "", active: true });
const categoryName = ref("");

const headerMenuItems = computed<MenuItem[]>(() => [{ id: "add-category", label: props.t.addCategory }]);

const categoryFilterOptions = computed(() => [
  { value: "", label: props.t.allCategories },
  ...categories.value.map((c) => ({ value: c.id, label: c.name })),
]);
const categoryOptions = computed(() => [
  { value: "", label: props.t.noCategory },
  ...categories.value.map((c) => ({ value: c.id, label: c.name })),
]);
const selectedCategoryName = computed(
  () => categories.value.find((c) => c.id === selectedCategory.value)?.name ?? "",
);
const hasActiveFilters = computed(
  () => Boolean(props.search.trim() || selectedCategory.value || props.view !== "all"),
);

const visible = computed(() => {
  const q = props.search.trim().toLowerCase();
  return products.value.filter((p) => {
    if (props.view === "low" && !(p.active && p.stock <= 3)) return false;
    if (props.view === "out" && !(p.active && p.stock <= 0)) return false;
    if (props.view === "inactive" && p.active) return false;
    if (selectedCategory.value && p.categoryId !== selectedCategory.value) return false;
    if (q && !`${p.name} ${p.sku} ${p.category ?? ""} ${p.description}`.toLowerCase().includes(q)) return false;
    return true;
  });
});

function rowMenuItems(p: Product): MenuItem[] {
  return [
    { id: "edit", label: props.t.edit },
    ...(p.active ? [{ id: "remove", label: props.t.remove, danger: true }] : []),
  ];
}
function onHeaderMenu(id: string): void {
  if (id === "add-category") { error.value = ""; showCategory.value = true; }
}
function onRowMenu(product: Product, id: string): void {
  if (id === "edit") openEdit(product);
  else if (id === "remove") { error.value = ""; confirmRemove.value = product; }
}
function clearFilters(): void {
  emit("update:search", "");
  selectedCategory.value = "";
  emit("update:view", "all");
}
function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "—";
}
function formatPrice(p: Product): string {
  return money(p.priceCents, props.store.currency, localeTag[props.locale]);
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [p, c] = await Promise.all([
      api<{ products: Product[] }>("/api/products"),
      api<{ categories: Category[] }>("/api/categories"),
    ]);
    products.value = p.products;
    categories.value = c.categories;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
  loading.value = false;
}
onMounted(load);

function openNew(): void {
  error.value = "";
  editing.value = null;
  Object.assign(form, {
    sku: "", name: "", description: "", price: "", stock: 0,
    categoryId: selectedCategory.value, photo: "", active: true,
  });
  showForm.value = true;
}
function openEdit(product: Product): void {
  error.value = "";
  editing.value = product;
  Object.assign(form, {
    sku: product.sku,
    name: product.name,
    description: product.description,
    price: (product.priceCents / 100).toLocaleString(localeTag[props.locale], { minimumFractionDigits: 2, useGrouping: false }),
    stock: product.stock,
    categoryId: product.categoryId ?? "",
    photo: product.photo,
    active: product.active,
  });
  showForm.value = true;
}
async function save(): Promise<void> {
  error.value = "";
  const payload = {
    sku: form.sku,
    name: form.name,
    description: form.description,
    priceCents: parseMoney(form.price),
    stock: Number(form.stock),
    categoryId: form.categoryId || null,
    photo: form.photo,
    active: form.active,
  };
  try {
    if (editing.value) await api(`/api/products/${editing.value.id}`, { method: "PUT", body: JSON.stringify(payload) });
    else await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
    showForm.value = false;
    props.notify(props.t.productSaved);
    await load();
    emit("changed");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
}
function askRemove(product: Product): void {
  error.value = "";
  showForm.value = false;
  confirmRemove.value = product;
}
async function remove(): Promise<void> {
  if (!confirmRemove.value) return;
  error.value = "";
  try {
    await api(`/api/products/${confirmRemove.value.id}`, { method: "DELETE" });
    confirmRemove.value = null;
    props.notify(props.t.productRemoved);
    await load();
    emit("changed");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
}
async function saveCategory(): Promise<void> {
  error.value = "";
  try {
    await api("/api/categories", { method: "POST", body: JSON.stringify({ name: categoryName.value }) });
    categoryName.value = "";
    showCategory.value = false;
    await load();
    props.notify(props.t.categoryCreated);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
}
function stockClass(p: Product): string {
  if (!p.active) return "neutro";
  return p.stock <= 0 ? "erro" : p.stock <= 3 ? "aviso" : "ok";
}
function stockLabel(p: Product): string {
  if (!p.active) return props.t.subCatalogInactive;
  return p.stock <= 0 ? props.t.outStock : `${p.stock} ${props.t.inStock}`;
}

defineExpose({ openNew });
</script>

<template>
  <div class="painel-area">
    <div v-if="error && !showForm && !showCategory && !confirmRemove" class="erro-box" role="alert">{{ error }}</div>

    <div class="barra-acoes">
      <input
        class="busca"
        type="text"
        :value="search"
        :placeholder="t.searchCatalogPlaceholder"
        :aria-label="t.searchCatalogPlaceholder"
        @input="emit('update:search', ($event.target as HTMLInputElement).value)"
      />
      <div class="filtro-select">
        <UiSelect v-model="selectedCategory" :options="categoryFilterOptions" :label="t.category" />
      </div>
      <UiMenu :items="headerMenuItems" :label="t.moreActions" @select="onHeaderMenu" />
    </div>

    <div v-if="hasActiveFilters" class="filtros-ativos">
      <button v-if="view === 'low'" type="button" class="chip-filtro aviso" @click="emit('update:view', 'all')">
        <span>{{ t.filterLowStock }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="view === 'out'" type="button" class="chip-filtro erro" @click="emit('update:view', 'all')">
        <span>{{ t.filterOutStock }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="view === 'inactive'" type="button" class="chip-filtro" @click="emit('update:view', 'all')">
        <span>{{ t.filterInactive }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="selectedCategoryName" type="button" class="chip-filtro" @click="selectedCategory = ''">
        <span>{{ selectedCategoryName }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="search.trim()" type="button" class="chip-filtro" @click="emit('update:search', '')">
        <span>“{{ search.trim() }}”</span><X :size="12" aria-hidden="true" />
      </button>
      <button type="button" class="btn btn-texto btn-pequeno" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>

    <p v-if="loading" class="estado-vazio">{{ t.loading }}</p>
    <div v-else-if="!products.length" class="vazio">
      <p>{{ t.emptyProducts }}</p>
      <button type="button" class="btn btn-vazado" @click="openNew">{{ t.addProduct }}</button>
    </div>
    <div v-else-if="!visible.length" class="vazio">
      <p>{{ t.noResults }}</p>
      <button v-if="hasActiveFilters" type="button" class="btn btn-vazado" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>
    <div v-else class="resource-card">
      <div class="resource-head" aria-hidden="true">
        <span>{{ t.catalogTitle }}</span>
        <span>{{ t.price }}</span>
        <span>{{ t.stock }}</span>
      </div>
      <ul class="resource-list">
        <li v-for="p in visible" :key="p.id" class="resource-row" :class="{ inativo: !p.active }">
          <button type="button" class="res-open" @click="openEdit(p)">
            <span class="res-thumb">
              <img v-if="p.photo" :src="p.photo" :alt="p.name" />
              <span v-else class="res-thumb-letra" aria-hidden="true">{{ initials(p.name) }}</span>
            </span>
            <span class="res-main">
              <strong>{{ p.name }}</strong>
              <span class="res-meta">
                <code>{{ p.sku }}</code>
                <span v-if="p.category">{{ p.category }}</span>
              </span>
            </span>
            <span class="res-pc num">{{ formatPrice(p) }}</span>
            <span class="res-stock">
              <span class="estoque" :class="stockClass(p)">{{ stockLabel(p) }}</span>
            </span>
          </button>
          <div class="res-menu">
            <UiMenu :items="rowMenuItems(p)" :label="`${t.moreActions}: ${p.name}`" compact @select="onRowMenu(p, $event)" />
          </div>
        </li>
      </ul>
    </div>

    <UiDrawer
      v-if="showForm"
      :title="editing ? t.editProduct : t.addProduct"
      :subtitle="editing ? editing.sku : undefined"
      :close-label="t.close"
      @close="showForm = false"
    >
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <div class="campo">
        <span class="campo-rotulo">{{ t.photo }}</span>
        <PhotoField
          v-model="form.photo"
          :label="t.photo"
          :choose-label="t.photoChoose"
          :change-label="t.photoChange"
          :remove-label="t.photoRemove"
        />
      </div>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.productName }}</span><input v-model="form.name" type="text" /></label>
        <label class="campo"><span>{{ t.sku }}</span><input v-model="form.sku" type="text" /></label>
        <label class="campo"><span>{{ t.price }} ({{ store.currency }})</span><input v-model="form.price" type="text" inputmode="decimal" :placeholder="(49.9).toLocaleString(localeTag[locale], { minimumFractionDigits: 2 })" /></label>
        <div class="campo">
          <span>{{ t.stock }}</span>
          <UiNumber v-model="form.stock" :label="t.stock" :min="0" :max="1000000" />
        </div>
      </div>
      <div class="campo">
        <span class="campo-rotulo">{{ t.category }}</span>
        <UiSelect v-model="form.categoryId" :options="categoryOptions" :label="t.category" />
      </div>
      <label class="campo"><span>{{ t.description }}</span><textarea v-model="form.description" /></label>
      <UiCheck v-model="form.active">{{ t.active }}</UiCheck>
      <template #footer>
        <button v-if="editing && editing.active" type="button" class="btn btn-vazado btn-perigo-texto" @click="askRemove(editing)">
          {{ t.remove }}
        </button>
        <div class="spacer" />
        <button type="button" class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="save">{{ t.save }}</button>
      </template>
    </UiDrawer>

    <UiModal v-if="showCategory" :title="t.addCategory" :close-label="t.close" @close="showCategory = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo"><span>{{ t.categoryName }}</span><input v-model="categoryName" type="text" /></label>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="showCategory = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="saveCategory">{{ t.save }}</button>
      </div>
    </UiModal>

    <UiModal v-if="confirmRemove" :title="t.remove" :close-label="t.close" @close="confirmRemove = null">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <p>{{ t.confirmRemove }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="confirmRemove = null">{{ t.cancel }}</button>
        <button type="button" class="btn btn-perigo" @click="remove">{{ t.remove }}</button>
      </div>
    </UiModal>
  </div>
</template>
