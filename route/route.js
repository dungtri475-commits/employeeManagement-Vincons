(function (window) {
  "use strict";

  window.EmployeeApp = window.EmployeeApp || {};

  /**
   * Application route table.
   * Add new pages here as the front-end grows.
   */
  const ROUTES = [
    {
      path: "/input-employee",
      name: "inputEmployee",
      title: "Quản lý học viên - Nhập thông tin",
      templateUrl: "./page/inputEmployee/inputEmployee.html",
      styleUrl: "./page/inputEmployee/inputEmployee.css",
      pageKey: "inputEmployee",
    },
  ];

  const DEFAULT_ROUTE = "/input-employee";

  function normalizePath(rawHash) {
    if (!rawHash || rawHash === "#" || rawHash === "#/") {
      return DEFAULT_ROUTE;
    }
    const cleaned = rawHash.replace(/^#/, "").split("?")[0];
    return cleaned.startsWith("/") ? cleaned : "/" + cleaned;
  }

  function matchRoute(rawHash) {
    const path = normalizePath(rawHash);
    return (
      ROUTES.find(function (route) {
        return route.path === path;
      }) || ROUTES[0]
    );
  }

  window.EmployeeApp.RouteConfig = {
    ROUTES: ROUTES,
    DEFAULT_ROUTE: DEFAULT_ROUTE,
    normalizePath: normalizePath,
    matchRoute: matchRoute,
  };
})(window);
