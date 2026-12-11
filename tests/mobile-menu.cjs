const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));

  try {
    const response = await page.goto("https://michael-coker-dev.github.io/michael-coker-portfolio/", { waitUntil: "networkidle", timeout: 60000 });
    if (!response || !response.ok()) throw new Error(`Live site returned HTTP ${response?.status() ?? "no response"}`);

    const homepageTheme = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim());
    if (homepageTheme !== "#f7faff") throw new Error("Homepage does not use the white and blue theme: " + homepageTheme);

    const toggle = page.locator(".menu-toggle");
    const nav = page.locator(".nav");
    await toggle.waitFor({ state: "visible" });
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) {
      throw new Error("Horizontal overflow detected at 390px");
    }

    const iconColor = await toggle.locator("span").first().evaluate(el => getComputedStyle(el).backgroundColor);

    await toggle.click();
    if (await toggle.getAttribute("aria-expanded") !== "true" || !(await nav.evaluate(el => el.classList.contains("open")))) {
      throw new Error("Hamburger did not open navigation or update aria-expanded");
    }

    await page.keyboard.press("Escape");
    if (await toggle.getAttribute("aria-expanded") !== "false" || !(await toggle.evaluate(el => document.activeElement === el))) {
      throw new Error("Escape did not close menu and return focus to toggle");
    }

    await toggle.click();
    await nav.locator('a[href="#work"]').click();
    if (await toggle.getAttribute("aria-expanded") !== "false") {
      throw new Error("Selecting a navigation link did not close the menu");
    }

    await toggle.click();
    // Click well below the dropdown so the test target is unambiguously outside it.
    await page.mouse.click(380, 800);
    if (await toggle.getAttribute("aria-expanded") !== "false") {
      throw new Error("Outside click did not close the menu");
    }

    const caseStudyResults = [];
    for (const path of ["/exnya.html", "/fund-grow.html"]) {
      const caseResponse = await page.goto("https://michael-coker-dev.github.io/michael-coker-portfolio" + path, { waitUntil: "networkidle", timeout: 60000 });
      if (!caseResponse || !caseResponse.ok()) throw new Error(path + " returned HTTP " + (caseResponse?.status() ?? "no response"));
      const details = await page.evaluate(() => ({
        title: document.title,
        background: getComputedStyle(document.documentElement).backgroundColor,
        theme: getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        stylesheet: [...document.styleSheets].some(sheet => sheet.href && sheet.href.includes("case-study.css"))
      }));
      if (!details.title) throw new Error(path + " has no document title");
      if (details.scrollWidth > details.viewportWidth) throw new Error(path + " has horizontal overflow at 390px");
      if (details.theme !== "#f7faff") throw new Error(path + " does not use the white and blue theme: " + details.theme);
      if (!details.stylesheet) throw new Error(path + " did not load case-study.css");
      caseStudyResults.push({ path, status: caseResponse.status(), title: details.title, background: details.background, horizontalOverflow: false, stylesheetLoaded: true });
    }

    if (failures.length) throw new Error("Browser errors: " + failures.join("; "));
    console.log(JSON.stringify({ result: "PASS", status: response.status(), viewport: "390x844", homepage: { horizontalOverflow: false, escapeClosesAndReturnsFocus: true, navLinkCloses: true, outsideClickCloses: true }, caseStudies: caseStudyResults, hamburgerBarColor: iconColor, pageErrors: failures }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ result: "FAIL", error: error.message, pageErrors: failures }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
