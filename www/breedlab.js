// Keeps the learner code in this browser so progress carries over between visits.
(function () {
  function stored() {
    try { return window.localStorage.getItem('bl_code') || ''; } catch (e) { return ''; }
  }
  $(document).on('shiny:connected', function () {
    Shiny.setInputValue('stored_code', stored(), { priority: 'event' });
  });
  Shiny.addCustomMessageHandler('bl_save_code', function (code) {
    try { window.localStorage.setItem('bl_code', code); } catch (e) {}
  });
  Shiny.addCustomMessageHandler('bl_scroll_top', function (x) { window.scrollTo(0, 0); });
})();
