<script setup>
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';

const { lang } = useData();
const isVi = computed(() =>
  String(lang.value || '')
    .toLowerCase()
    .startsWith('vi'),
);

async function handleOpenInstallModal() {
  if (typeof window === 'undefined') return;
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const userscriptUrl = isLocal
    ? `${window.location.origin}${withBase('/dist/sremote.user.js')}`
    : 'https://raw.githubusercontent.com/SweetSea-ButImNotSweet/sremote/main/dist/sremote.user.js';
  try {
    const { showInstallModal, sremote } = await import('@sremote/sdk');
    const open = showInstallModal || sremote?.showInstallModal;
    if (typeof open === 'function') {
      open({
        userscriptUrl,
        title: isVi.value ? 'Yêu cầu SRemote Userscript' : 'SRemote Userscript Required',
        description: isVi.value
          ? 'Trang web cần SRemote Userscript để tương tác và điều khiển media trong iframe cross-origin.'
          : 'This site needs SRemote Userscript to control cross-origin embedded media iframes.',
        learnMoreText: isVi.value ? 'Tại sao cần cài script này?' : 'Why install this script?',
      });
    }
  } catch (err) {
    console.warn('[SRemote Docs] Failed to open install modal:', err);
  }
}
</script>

<template>
  <div class="sr-install-nav-wrap">
    <button
      type="button"
      class="sr-install-nav-btn"
      :title="isVi ? 'Cài đặt SRemote Userscript' : 'Install SRemote Userscript'"
      @click="handleOpenInstallModal"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      <span>{{ isVi ? 'Cài Userscript' : 'Install Userscript' }}</span>
    </button>
  </div>
</template>

<style scoped>
.sr-install-nav-wrap {
  display: flex;
  align-items: center;
  margin-left: 12px;
}

.sr-install-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  color: #ffffff;
  background-color: var(--vp-c-brand-3, #10b981);
  border: 1px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.2s ease, transform 0.15s ease;
}

.sr-install-nav-btn:hover {
  background-color: var(--vp-c-brand-2, #059669);
}

.sr-install-nav-btn:active {
  transform: translateY(1px);
}

@media (max-width: 767px) {
  .sr-install-nav-wrap {
    margin-left: 8px;
  }
  .sr-install-nav-btn span {
    display: none;
  }
  .sr-install-nav-btn {
    padding: 6px;
  }
}
</style>
