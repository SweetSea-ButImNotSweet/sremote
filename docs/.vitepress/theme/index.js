import DefaultTheme from 'vitepress/theme';
import RecipesPlayground from '../components/RecipesPlayground.vue';
import Layout from './Layout.vue';

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('RecipesPlayground', RecipesPlayground);
  },
};
