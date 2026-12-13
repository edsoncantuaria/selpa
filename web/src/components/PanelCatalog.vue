<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, money, parseMoney, type Category, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";
import PhotoField from "./PhotoField.vue";

const props = defineProps<{ t: Messages; locale: Locale; store: StoreInfo; notify: (msg: string) => void }>();
const products = ref<Product[]>([]);
const categories = ref<Category[]>([]);
const search = ref("");
const loading = ref(true);
const error = ref("");
const editing = ref<Product | null>(null);
const showForm = ref(false);
const showCategory = ref(false);
const confirmRemove = ref<Product | null>(null);
const form = reactive({ sku: "", name: "", description: "", price: "", stock: 0, categoryId: "", photo: "", active: true });
const categoryName = ref("");

const visible = computed(() => products.value.filter((p) =>
  `${p.name} ${p.sku} ${p.category ?? ""}`.toLowerCase().includes(search.value.toLowerCase())));
const categoryOptions = computed(() => [
  { value: "", label: props.t.noCategory },
  ...categories.value.map((c) => ({ value: c.id, label: c.name })),
]);

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [p, c] = await Promise.all([
      api<{ products: Product[] }>("/api/products"),
      api<{ categories: Category[] }>("/api/categories"),
    ]);
    products.value = p.products; categories.value = c.categories;
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
  loading.value = false;
}
onMounted(load);

function openNew(): void {
  editing.value = null;
  Object.assign(form, { sku: "", name: "", description: "", price: "", stock: 0, categoryId: "", photo: "", active: true });
  showForm.value = true;
}
function openEdit(product: Product): void {
  editing.value = product;
  Object.assign(form, {
    sku: product.sku, name: product.name, description: product.description,
    price: (product.priceCents / 100).toFixed(2).replace(".", ","), stock: product.stock,
    categoryId: product.categoryId ?? "", photo: product.photo, active: product.active,
  });
  showForm.value = true;
}
async function save(): Promise<void> {
  error.value = "";
  const payload = {
    sku: form.sku, name: form.name, description: form.description,
    priceCents: parseMoney(form.price), stock: Number(form.stock),
    categoryId: form.categoryId || null, photo: form.photo, active: form.active,
  };
  try {
    if (editing.value) await api(`/api/products/${editing.value.id}`, { method: "PUT", body: JSON.stringify(payload) });
    else await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
    showForm.value = false;
    props.notify(props.t.save + " ✓");
    await load();
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function remove(): Promise<void> {
  if (!confirmRemove.value) return;
  await api(`/api/products/${confirmRemove.value.id}`, { method: "DELETE" });
  confirmRemove.value = null;
  await load();
}
async function saveCategory(): Promise<void> {
  await api("/api/categories", { method: "POST", body: JSON.stringify({ name: categoryName.value }) });
  categoryName.value = ""; showCategory.value = false;
  await load();
}
function stockClass(p: Product): string { return p.stock <= 0 ? "erro" : p.stock <= 3 ? "aviso" : "ok"; }
function stockLabel(p: Product): string {
  return p.stock <= 0 ? `✕ ${props.t.outStock}` : `${p.stock <= 3 ? "!" : "✓"} ${p.stock} ${props.t.inStock}`;
}
</script>

<template>
  <div>
    <div class="topo">
      <h1>{{ t.catalogTitle }}</h1><div class="spacer" />
      <button class="btn btn-vazado" @click="showCategory = true">{{ t.addCategory }}</button>
      <button class="btn btn-acao" @click="openNew">{{ t.addProduct }}</button>
    </div>
    <p class="sub">{{ t.catalogSub }}</p>
    <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
    <div class="barra-acoes">
      <input v-model="search" class="busca" type="text" :placeholder="t.searchPlaceholder" :aria-label="t.searchPlaceholder" />
    </div>
    <p v-if="loading">{{ t.loading }}</p>
    <div v-else-if="!visible.length" class="vazio">{{ t.emptyProducts }}</div>
    <div v-else class="prateleira-app">
      <article v-for="p in visible" :key="p.id" class="produto" :class="{ inativo: !p.active }">
        <img v-if="p.photo" :src="p.photo" :alt="p.name" />
        <div v-else class="sem-foto">{{ p.name }}</div>
        <h3>{{ p.name }}</h3>
        <span class="meta">{{ p.sku }}<template v-if="p.category"> · {{ p.category }}</template></span>
        <span class="preco num">{{ money(p.priceCents, store.currency, localeTag[locale]) }}</span>
        <span class="estoque" :class="stockClass(p)">{{ stockLabel(p) }}</span>
        <div class="acoes">
          <button class="btn btn-vazado btn-pequeno" @click="openEdit(p)">{{ t.editProduct }}</button>
          <button v-if="p.active" class="btn btn-vazado btn-pequeno" @click="confirmRemove = p">{{ t.remove }}</button>
        </div>
      </article>
    </div>

    <UiModal v-if="showForm" :title="editing ? t.editProduct : t.addProduct" @close="showForm = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <label class="campo"><span>{{ t.photo }}</span><PhotoField v-model="form.photo" :label="t.photo" /></label>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.productName }}</span><input v-model="form.name" type="text" /></label>
        <label class="campo"><span>{{ t.sku }}</span><input v-model="form.sku" type="text" /></label>
        <label class="campo"><span>{{ t.price }} ({{ store.currency }})</span><input v-model="form.price" type="text" inputmode="decimal" placeholder="49,90" /></label>
        <label class="campo"><span>{{ t.stock }}</span><input v-model.number="form.stock" type="number" min="0" /></label>
      </div>
      <label class="campo"><span>{{ t.category }}</span>
        <UiSelect v-model="form.categoryId" :options="categoryOptions" :label="t.category" /></label>
      <label class="campo"><span>{{ t.description }}</span><textarea v-model="form.description" /></label>
      <label class="check"><input v-model="form.active" type="checkbox" /> {{ t.active }}</label>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button class="btn btn-acao" @click="save">{{ t.save }}</button>
      </div>
    </UiModal>

    <UiModal v-if="showCategory" :title="t.addCategory" @close="showCategory = false">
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
