(function (window, document) {
  "use strict";

  window.EmployeeApp = window.EmployeeApp || {};

  const Router = {
    container: null,
    currentPage: null,

    init: function (containerSelector) {
      this.container = document.querySelector(containerSelector || "#app");
      if (!this.container) {
        console.error("[Router] Mount container not found:", containerSelector);
        return;
      }

      window.addEventListener("hashchange", this.handleRouteChange.bind(this));
      this.handleRouteChange();
    },

    navigate: function (path) {
      const normalized = path.startsWith("/") ? path : "/" + path;
      if (window.location.hash === "#" + normalized) {
        this.handleRouteChange();
        return;
      }
      window.location.hash = "#" + normalized;
    },

    loadPageStyle: function (styleUrl) {
      return new Promise(function (resolve) {
        const existing = document.querySelector('link[data-page-style="true"]');
        if (existing && existing.getAttribute("href") === styleUrl) {
          resolve();
          return;
        }

        if (existing) {
          existing.remove();
        }

        if (!styleUrl) {
          resolve();
          return;
        }

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = styleUrl;
        link.setAttribute("data-page-style", "true");
        link.onload = function () {
          resolve();
        };
        link.onerror = function () {
          console.warn("[Router] Failed to load page stylesheet:", styleUrl);
          resolve();
        };
        document.head.appendChild(link);
      });
    },

    loadTemplate: async function (route, pageModule) {
      try {
        const response = await fetch(route.templateUrl, { cache: "no-cache" });
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return await response.text();
      } catch (err) {
        // Fallback when opened directly via file:// where fetch is blocked by CORS
        if (pageModule && typeof pageModule.getFallbackTemplate === "function") {
          return pageModule.getFallbackTemplate();
        }
        throw err;
      }
    },

    handleRouteChange: async function () {
      const RouteConfig = window.EmployeeApp.RouteConfig;
      const pages = window.EmployeeApp.Pages || {};
      const route = RouteConfig.matchRoute(window.location.hash);
      const pageModule = pages[route.pageKey];

      if (
        this.currentPage &&
        typeof this.currentPage.destroy === "function"
      ) {
        this.currentPage.destroy();
      }

      document.title = route.title || "Quản lý học viên";

      try {
        const [, html] = await Promise.all([
          this.loadPageStyle(route.styleUrl),
          this.loadTemplate(route, pageModule),
        ]);

        this.container.innerHTML = html;

        if (pageModule && typeof pageModule.init === "function") {
          pageModule.init(this.container);
          this.currentPage = pageModule;
        } else {
          this.currentPage = null;
        }
      } catch (error) {
        console.error("[Router] Failed to render route:", route.path, error);
        this.container.innerHTML =
          '<div class="router-loading">Không thể tải giao diện. Vui lòng thử lại.</div>';
      }
    },
  };

  window.EmployeeApp.Router = Router;

  document.addEventListener("DOMContentLoaded", function () {
    Router.init("#app");
  });
})(window, document);
