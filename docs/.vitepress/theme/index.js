import DefaultTheme from 'vitepress/theme';
import RecipesPlayground from '../components/RecipesPlayground.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('RecipesPlayground', RecipesPlayground);
  },
};
