<script setup>
import DefaultTheme from 'vitepress/theme';
import InstallUserscriptBtn from './InstallUserscriptBtn.vue';

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #nav-bar-content-after>
      <InstallUserscriptBtn />
    </template>
  </Layout>
</template>
