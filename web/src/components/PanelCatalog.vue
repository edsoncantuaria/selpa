<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, money, parseMoney, type Category, type NotifyFn, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiDrawer from "./UiDrawer.vue";
import UiMenu, { type MenuItem } from "./UiMenu.vue";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";
import PhotoField from "./PhotoField.vue";

const props = defineProps<{
  t: Messages;
  locale: Locale;
  store: StoreInfo;
  notify: NotifyFn;
  quickFilter: "all" | "lowStock";
}>();
const emit = defineEmits<{ "update:quickFilter": [value: "all" | "lowStock"]; changed: [] }>();

const products = ref<Product[]>([]);
const categories = ref<Category[]>([]);
const search = ref("");
const selectedCategory = ref("");
const loading = ref(true);
const error = ref("");
const editing = ref<Product | null>(null);
const showForm = ref(false);
const showCategory = ref(false);
const confirmRemove = ref<Product | null>(null);
const form = reactive({ sku: "", name: "", description: "", price: "", stock: 0, categoryId: "", photo: "", active: true });
const categoryName = ref("");

const headerMenuItems = computed<MenuItem[]>(() => [
  { id: "add-category", label: props.t.addCategory },
]);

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
  () => Boolean(search.value.trim() || selectedCategory.value || props.quickFilter === "lowStock"),
);

const visible = computed(() => {
  const q = search.value.trim().toLowerCase();
  return products.value.filter((p) => {
    if (props.quickFilter === "lowStock" && !(p.active && p.stock <= 3)) return false;
    if (selectedCategory.value && p.categoryId !== selectedCategory.value) return false;
    if (q && !`${p.name} ${p.sku} ${p.category ?? ""}`.toLowerCase().includes(q)) return false;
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
  if (id === "add-category") showCategory.value = true;
}

function onRowMenu(product: Product, id: string): void {
  if (id === "edit") openEdit(product);
  else if (id === "remove") confirmRemove.value = product;
}

function clearFilters(): void {
  search.value = "";
  selectedCategory.value = "";
  emit("update:quickFilter", "all");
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
  Object.assign(form, { sku: "", name: "", description: "", price: "", stock: 0, categoryId: selectedCategory.value, photo: "", active: true });
  showForm.value = true;
}

function openEdit(product: Product): void {
  error.value = "";
  editing.value = product;
  Object.assign(form, {
    sku: product.sku,
    name: product.name,
    description: product.description,
    price: (product.priceCents / 100).toFixed(2).replace(".", ","),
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

async function remove(): Promise<void> {
  if (!confirmRemove.value) return;
  await api(`/api/products/${confirmRemove.value.id}`, { method: "DELETE" });
  confirmRemove.value = null;
  props.notify(props.t.productRemoved);
  await load();
  emit("changed");
}

async function saveCategory(): Promise<void> {
  error.value = "";
  try {
    await api("/api/categories", { method: "POST", body: JSON.stringify({ name: categoryName.value }) });
    categoryName.value = "";
    showCategory.value = false;
    await load();
    props.notify(props.t.categoryCreated, { label: props.t.addProduct, onClick: openNew });
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
}

function stockClass(p: Product): string { return p.stock <= 0 ? "erro" : p.stock <= 3 ? "aviso" : "ok"; }
function stockLabel(p: Product): string {
  return p.stock <= 0 ? props.t.outStock : `${p.stock} ${props.t.inStock}`;
}
</script>

<template>
  <div>
    <div class="topo">
      <h1>{{ t.catalogTitle }}</h1>
      <div class="spacer" />
      <UiMenu :items="headerMenuItems" :label="t.moreActions" @select="onHeaderMenu" />
      <button class="btn btn-acao" @click="openNew">{{ t.addProduct }}</button>
    </div>
    <p class="sub">{{ t.catalogSub }}</p>
    <div v-if="error && !showForm && !showCategory" class="erro-box" role="alert">{{ error }}</div>

    <div class="barra-acoes">
      <input
        v-model="search"
        class="busca"
        type="text"
        :placeholder="t.searchPlaceholder"
        :aria-label="t.searchPlaceholder"
      />
      <div class="filtro-select">
        <UiSelect v-model="selectedCategory" :options="categoryFilterOptions" :label="t.category" />
      </div>
    </div>

    <div v-if="quickFilter === 'lowStock' || selectedCategory" class="chips-filtro">
      <button
        v-if="quickFilter === 'lowStock'"
        type="button"
        class="chip-filtro aviso"
        @click="emit('update:quickFilter', 'all')"
      >
        <span>{{ t.filterLowStock }}</span>
        <span aria-hidden="true">×</span>
      </button>
      <button
        v-if="selectedCategoryName"
        type="button"
        class="chip-filtro"
        @click="selectedCategory = ''"
      >
        <span>{{ selectedCategoryName }}</span>
        <span aria-hidden="true">×</span>
      </button>
    </div>

    <p v-if="loading">{{ t.loading }}</p>
    <div v-else-if="!products.length" class="vazio">
      <p>{{ t.emptyProducts }}</p>
      <button class="btn btn-acao" @click="openNew">{{ t.addProduct }}</button>
    </div>
    <div v-else-if="!visible.length" class="vazio">
      <p>{{ t.noResults }}</p>
      <button v-if="hasActiveFilters" class="btn btn-vazado" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>
    <div v-else class="prateleira-app">
      <article
        v-for="p in visible"
        :key="p.id"
        class="produto produto-clicavel"
        :class="{ inativo: !p.active }"
        @click="openEdit(p)"
      >
        <img v-if="p.photo" :src="p.photo" :alt="p.name" />
        <div v-else class="sem-foto">{{ p.name }}</div>
        <div class="produto-info">
          <h3>{{ p.name }}</h3>
          <div class="meta-linha">
            <span v-if="p.category" class="meta">{{ p.category }}</span>
            <span class="estoque" :class="stockClass(p)">{{ stockLabel(p) }}</span>
          </div>
        </div>
        <div class="etiqueta-preco">
          <span class="sku">{{ p.sku }}</span>
          <strong class="preco num">{{ money(p.priceCents, store.currency, localeTag[locale]) }}</strong>
        </div>
        <div class="acoes" @click.stop>
          <UiMenu :items="rowMenuItems(p)" :label="`${t.moreActions}: ${p.name}`" compact @select="onRowMenu(p, $event)" />
        </div>
      </article>
    </div>

    <UiDrawer
      v-if="showForm"
      :title="editing ? t.editProduct : t.addProduct"
      :subtitle="editing ? editing.sku : undefined"
      :close-label="t.close"
      @close="showForm = false"
    >
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo">
        <span>{{ t.photo }}</span>
        <PhotoField
          v-model="form.photo"
          :label="t.photo"
          :choose-label="t.photoChoose"
          :change-label="t.photoChange"
          :remove-label="t.photoRemove"
        />
      </label>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.productName }}</span><input v-model="form.name" type="text" /></label>
        <label class="campo"><span>{{ t.sku }}</span><input v-model="form.sku" type="text" /></label>
        <label class="campo"><span>{{ t.price }} ({{ store.currency }})</span><input v-model="form.price" type="text" inputmode="decimal" placeholder="49,90" /></label>
        <label class="campo"><span>{{ t.stock }}</span><input v-model.number="form.stock" type="number" min="0" /></label>
      </div>
      <label class="campo">
        <span>{{ t.category }}</span>
        <UiSelect v-model="form.categoryId" :options="categoryOptions" :label="t.category" />
      </label>
      <label class="campo"><span>{{ t.description }}</span><textarea v-model="form.description" /></label>
      <label class="check"><input v-model="form.active" type="checkbox" /> {{ t.active }}</label>
      <template #footer>
        <button v-if="editing && editing.active" type="button" class="btn btn-vazado btn-perigo-texto" @click="showForm = false; confirmRemove = editing">
          {{ t.remove }}
        </button>
        <div class="spacer" />
        <button type="button" class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="save">{{ t.save }}</button>
      </template>
    </UiDrawer>

    <UiModal v-if="showCategory" :title="t.addCategory" @close="showCategory = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo"><span>{{ t.categoryName }}</span><input v-model="categoryName" type="text" /></label>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="showCategory = false">{{ t.cancel }}</button>
        <button class="btn btn-acao" @click="saveCategory">{{ t.save }}</button>
      </div>
    </UiModal>

    <UiModal v-if="confirmRemove" :title="t.remove" @close="confirmRemove = null">
      <p>{{ t.confirmRemove }}</p>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="confirmRemove = null">{{ t.cancel }}</button>
        <button class="btn btn-perigo" @click="remove">{{ t.yes }}</button>
      </div>
    </UiModal>
  </div>
</template>
