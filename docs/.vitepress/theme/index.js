import DefaultTheme from 'vitepress/theme';
import RecipesPlayground from '../components/RecipesPlayground.vue';
import SdklessSandbox from '../components/SdklessSandbox.vue';
import Layout from './Layout.vue';

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('RecipesPlayground', RecipesPlayground);
    app.component('SdklessSandbox', SdklessSandbox);
  },
};
