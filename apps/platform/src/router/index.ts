import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import PartyView from '../views/PartyView.vue';
import GameView from '../views/GameView.vue';
import AdminView from '../views/AdminView.vue';

const router = createRouter({
  history: createWebHistory(),
  // A game opened from a scrolled party page would start with its title under the fixed
  // Leave/language controls. Query-only changes (home tabs) keep their position.
  scrollBehavior: (to, from, savedPosition) =>
    savedPosition ?? (to.path === from.path ? false : { top: 0 }),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/party/:inviteCode',
      name: 'party',
      component: PartyView,
      props: true,
    },
    {
      path: '/admin/:section(logs|parties)?',
      name: 'admin',
      component: AdminView,
      props: (route) => ({ section: route.params.section ?? 'logs' }),
    },
    {
      path: '/party/:inviteCode/game/:gameId',
      name: 'game',
      component: GameView,
      props: true,
    },
    // Unknown URLs (typos, stale links) land on home instead of a blank page.
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

export default router;
