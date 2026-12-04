import { initTheme } from './services/theme-service.js';
import { onAuthStateChange } from './auth/auth-service.js';
import { renderNavbar } from './components/navbar.js';
import { renderFooter } from './components/footer.js';
import { initFloatingAiWidget } from './components/ai-chat-widget.js';
import { initScrollReveal } from './utils/scroll-reveal.js';

export async function initPublicPage({ pageKey = 'home', enableWidget = true, speciesContext = null } = {}) {
  if (pageKey === 'quiz-session' || window.location.pathname.includes('quiz-session')) {
    enableWidget = false;
  }
  initTheme();
  const authContext = await renderNavbar(pageKey);
  renderFooter();
  initScrollReveal();

  let widget = null;
  if (enableWidget) {
    widget = await initFloatingAiWidget({ pageKey, speciesContext });
  }

  onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      widget?.clearSessionOnSignOut?.();
      renderNavbar(pageKey);
    } else if (event === 'SIGNED_IN') {
      renderNavbar(pageKey);
    }
  });

  return { authContext, widget };
}
