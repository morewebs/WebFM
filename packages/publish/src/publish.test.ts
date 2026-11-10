import type { Asset, Interaction, Page, Project, SceneNode } from "@webfm/model";
import {
  addCollection,
  addCollectionItem,
  addCollectionPage,
  createCodeComponent,
  createCodeComponentNode,
  createComponentDefinition,
  createComponentInstance,
  createFrame,
  createImage,
  createPage,
  createProject,
  createText,
  setCollectionItemValue,
} from "@webfm/model";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { relativeCodeScriptHref, renderPageDocument } from "./document";
import { getAdapter, listAdapters, publishWithAdapter, staticAdapter, zipFiles } from "./index";
import type { AssetResolver, PublishInput } from "./types";

type TestRequest = PublishInput & { adapterId: string };

const NOW = "2026-01-01T00:00:00.000Z";

function page(name: string, path: string, children: SceneNode[] = [], id = "page"): Page {
  return createPage({
    id: `page_${id}`,
    name,
    path,
    root: createFrame({
      id: `node_root_${id}`,
      name: "Desktop",
      props: {
        size: { width: { mode: "fill" }, height: { mode: "hug" } },
        style: { fill: null },
      },
      children,
    }),
  });
}

function textNode(id: string, content: string): SceneNode {
  return createText({ id, name: content, content });
}

function projectWithPages(pages: Page[], name = "Acme"): Project {
  const project = createProject({ name, now: NOW });
  project.pages = pages;
  return project;
}

interface AssetEntry {
  bytes: Uint8Array;
  path?: string;
  mimeType?: string;
}

function resolver(entries: Record<string, AssetEntry> = {}): AssetResolver {
  return {
    async resolve(assetId) {
      const entry = entries[assetId];
      if (!entry) return null;
      return {
        path: entry.path ?? "",
        mimeType: entry.mimeType ?? "application/octet-stream",
        bytes: entry.bytes,
      };
    },
  };
}

function request(
  project: Project,
  assets: AssetResolver = resolver(),
  adapterId = "static",
): TestRequest {
  return { adapterId, project, config: {}, assets };
}

const LOGO: Asset = {
  id: "asset_logo",
  name: "logo.png",
  mimeType: "image/png",
  size: 4,
  url: "/api/projects/proj_1/assets/asset_logo",
  createdAt: NOW,
};

describe("adapter registry", () => {
  it("registers the static adapter", () => {
    expect(listAdapters()).toContainEqual({ id: "static", name: "Static site" });
    expect(getAdapter("static")).toBe(staticAdapter);
  });
});

describe("static adapter routes", () => {
  it("emits index.html for root and route folders for other pages", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
      page("About", "/about", [textNode("node_about", "About")], "about"),
      page("Team", "/a/b", [textNode("node_team", "Team")], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(Object.keys(result.files).sort()).toEqual([
      "a/b/index.html",
      "about/index.html",
      "index.html",
      "styles.css",
    ]);
    expect(result.entry).toBe("index.html");
  });

  it("suffixes colliding page paths", async () => {
    const project = projectWithPages([
      page("About", "/about", [], "about_one"),
      page("About duplicate", "/about/", [], "about_two"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const paths = Object.keys(result.files);

    expect(paths).toContain("about/index.html");
    expect(paths).toContain("about-2/index.html");
  });
});

describe("static adapter documents", () => {
  it("wraps the fragment in a complete document with title and stylesheet", async () => {
    const project = projectWithPages(
      [page("Home", "/", [textNode("node_hello", "Hello from WebFM")], "home")],
      "Acme",
    );

    const result = await staticAdapter.publish(request(project));
    const html = result.files["index.html"] as string;

    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('name="viewport"');
    expect(html).toContain("<title>Home — Acme</title>");
    expect(html).toContain('href="styles.css"');
    expect(html).toContain('class="wfm-page"');
    expect(html).toContain("Hello from WebFM");
  });

  it("links the stylesheet relative to the route depth", async () => {
    const project = projectWithPages([
      page("Home", "/", [], "home"),
      page("About", "/about", [], "about"),
      page("Team", "/a/b", [], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["index.html"]).toContain('href="styles.css"');
    expect(result.files["about/index.html"]).toContain('href="../styles.css"');
    expect(result.files["a/b/index.html"]).toContain('href="../../styles.css"');
  });

  it("escapes the page title", async () => {
    const project = projectWithPages([page("A <Home>", "/", [], "home")], "Acme & Co");

    const result = await staticAdapter.publish(request(project));
    const html = result.files["index.html"] as string;

    expect(html).toContain("<title>A &lt;Home&gt; — Acme &amp; Co</title>");
    expect(html).not.toContain("<title>A <Home>");
  });
});

describe("static adapter fonts", () => {
  it("renders each Google Fonts link before the shared stylesheet", () => {
    const html = renderPageDocument({
      title: "Home",
      stylesheetHref: "../styles.css",
      fontLinks: [
        "https://fonts.googleapis.com/css2?family=Montserrat&display=swap",
        "https://fonts.googleapis.com/css2?family=Source+Sans+3&display=swap",
      ],
      body: "<div></div>",
    });

    const montserrat = html.indexOf(
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat&amp;display=swap">',
    );
    const sourceSans = html.indexOf(
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Sans+3&amp;display=swap">',
    );
    const shared = html.indexOf('<link rel="stylesheet" href="../styles.css">');

    expect(montserrat).toBeGreaterThan(-1);
    expect(sourceSans).toBeGreaterThan(-1);
    expect(shared).toBeGreaterThan(-1);
    expect(montserrat).toBeLessThan(shared);
    expect(sourceSans).toBeLessThan(shared);
  });

  it("emits no font links when the project only uses system fonts", async () => {
    const project = projectWithPages([
      page(
        "Home",
        "/",
        [
          createText({
            id: "node_arial",
            name: "Arial",
            content: "System",
            props: { text: { fontFamily: "Arial" } },
          }),
        ],
        "home",
      ),
    ]);

    const result = await staticAdapter.publish(request(project));
    const html = result.files["index.html"] as string;

    expect(html).not.toContain("fonts.googleapis.com");
  });

  it("links the Google fonts a project uses in every page document", async () => {
    const project = projectWithPages([
      page(
        "Home",
        "/",
        [
          createText({
            id: "node_montserrat",
            name: "Montserrat",
            content: "Hello",
            props: { text: { fontFamily: "Montserrat" } },
          }),
        ],
        "home",
      ),
      page("About", "/about", [], "about"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const link =
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat&amp;display=swap">';

    expect(result.files["index.html"]).toContain(link);
    expect(result.files["about/index.html"]).toContain(link);
  });
});

describe("static adapter stylesheet", () => {
  it("concatenates every page CSS into one responsive stylesheet", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
      page("About", "/about", [textNode("node_about", "About")], "about"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const css = result.files["styles.css"] as string;

    expect(css).toContain("@media (max-width: 1199px)");
    expect(css).toContain(".wfm-node_home");
    expect(css).toContain(".wfm-node_about");
  });
});

describe("static adapter assets", () => {
  it("copies assets and uses their published URLs in the markup", async () => {
    const project = projectWithPages([
      page(
        "Home",
        "/",
        [
          createImage({
            id: "node_logo",
            name: "Logo",
            props: { image: { assetId: LOGO.id, src: "" } },
          }),
        ],
        "home",
      ),
    ]);
    project.assets = [LOGO];
    const bytes = new Uint8Array([1, 2, 3, 4]);

    const result = await staticAdapter.publish(
      request(project, resolver({ [LOGO.id]: { bytes } })),
    );

    const copied = result.files["assets/asset_logo-logo.png"];
    expect(copied).toBeInstanceOf(Uint8Array);
    expect([...(copied as Uint8Array)]).toEqual([1, 2, 3, 4]);

    const html = result.files["index.html"] as string;
    expect(html).toContain('src="/assets/asset_logo-logo.png"');
    expect(result.summary).toBe("1 pages, 1 assets");
  });

  it("uses the path supplied by the asset payload", async () => {
    const project = projectWithPages([
      page(
        "Home",
        "/",
        [
          createImage({
            id: "node_logo",
            name: "Logo",
            props: { image: { assetId: LOGO.id, src: "" } },
          }),
        ],
        "home",
      ),
    ]);
    project.assets = [LOGO];

    const result = await staticAdapter.publish(
      request(
        project,
        resolver({ [LOGO.id]: { bytes: new Uint8Array([9]), path: "media/hero.png" } }),
      ),
    );

    expect(result.files["media/hero.png"]).toBeInstanceOf(Uint8Array);
    expect(result.files["index.html"]).toContain('src="/media/hero.png"');
  });

  it("skips assets that fail to resolve", async () => {
    const project = projectWithPages([
      page(
        "Home",
        "/",
        [
          createImage({
            id: "node_logo",
            name: "Logo",
            props: { image: { assetId: LOGO.id, src: "" } },
          }),
        ],
        "home",
      ),
    ]);
    project.assets = [LOGO];

    const result = await staticAdapter.publish(request(project, resolver()));

    expect(Object.keys(result.files).some((path) => path.startsWith("assets/"))).toBe(false);
    expect(result.summary).toBe("1 pages, 0 assets");
  });
});

describe("zipFiles", () => {
  it("produces a ZIP containing every entry", () => {
    const zip = zipFiles({
      "index.html": "<!doctype html>",
      "styles.css": ".wfm-page {}",
      "assets/a.bin": new Uint8Array([9, 8, 7]),
    });

    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);

    const unzipped = unzipSync(zip);
    expect(Object.keys(unzipped).sort()).toEqual(["assets/a.bin", "index.html", "styles.css"]);
    expect(unzipped["assets/a.bin"]).toBeInstanceOf(Uint8Array);
  });
});

describe("publishWithAdapter", () => {
  it("rejects an unknown adapter with a clear error", async () => {
    const project = projectWithPages([page("Home", "/", [], "home")]);

    await expect(publishWithAdapter(request(project, resolver(), "missing"))).rejects.toThrow(
      /Unknown publish adapter "missing"/,
    );
  });

  it("does not mutate the project", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_hello", "Hello")], "home"),
    ]);
    const snapshot = JSON.stringify(project);

    await publishWithAdapter(request(project));

    expect(JSON.stringify(project)).toBe(snapshot);
  });
});

describe("static adapter scroll runtime", () => {
  function scrollNode(): SceneNode {
    const card = createFrame({ id: "node_card", name: "Card" });
    const interaction: Interaction = {
      id: "i_scroll",
      trigger: "scroll",
      effect: "fade",
      direction: "up",
      duration: 300,
      delay: 0,
      easing: "ease",
    };
    card.interactions = [interaction];
    return card;
  }

  it("does not emit the runtime when the project has no scroll effects", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["webfm-scroll.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-scroll.js");
  });

  it("emits the runtime once and links it relative to route depth", async () => {
    const project = projectWithPages([
      page("Home", "/", [scrollNode()], "home"),
      page("About", "/about", [], "about"),
      page("Team", "/a/b", [], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const runtime = result.files["webfm-scroll.js"] as string;

    expect(runtime).toContain("__wfmScrollReady = true");
    expect(runtime).toContain('classList.add("wfm-js")');
    expect(runtime).toContain("IntersectionObserver");
    expect(runtime).toContain('querySelectorAll("[data-wfm-scroll]")');
    expect(result.files["index.html"]).toContain(
      '<script defer src="webfm-scroll.js"></script>',
    );
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-scroll.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-scroll.js"></script>',
    );
    const home = result.files["index.html"] as string;
    // The head script adds the class before paint and steps aside if the
    // deferred runtime never loads, so blocked JS cannot hide content forever.
    expect(home).toContain('document.documentElement.classList.add("wfm-js")');
    expect(home).toContain("__wfmScrollReady");
    expect(home.indexOf('<script>document.documentElement.classList.add("wfm-js")')).toBeLessThan(
      home.indexOf("</head>"),
    );
    expect(home.indexOf('<script defer src="webfm-scroll.js"></script>')).toBeLessThan(
      home.indexOf("</body>"),
    );
    expect(result.files["styles.css"]).toContain(
      '.wfm-js [data-wfm-scroll="i_scroll"]',
    );
    expect(result.files["index.html"]).toContain('data-wfm-scroll="i_scroll"');
  });

  it("includes the runtime in the zip file", async () => {
    const project = projectWithPages([
      page("Home", "/", [scrollNode()], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const unzipped = unzipSync(zipFiles(result.files));

    expect(unzipped["webfm-scroll.js"]).toBeInstanceOf(Uint8Array);
    expect(unzipped["index.html"]).toBeInstanceOf(Uint8Array);
  });
});

describe("static adapter code components", () => {
  function codeComponentProject(): Project {
    const definition = createCodeComponent({
      id: "code_hero",
      name: "Hero",
      source: `import * as React from "react";
import { addPropertyControls, ControlType } from "framer";

export default function Hero(props: { text?: string }) {
  return <div style={{ padding: 12 }}>{props.text ?? "Hero"}</div>;
}

addPropertyControls(Hero, {
  text: { type: ControlType.String, title: "Text", defaultValue: "Hero" },
});
`,
      defaultProps: { text: "Hello" },
    });
    const node = createCodeComponentNode({
      id: "node_hero",
      name: "Hero",
      codeComponentId: definition.id,
      propertyValues: { text: "Hi" },
    });
    const project = projectWithPages(
      [
        page("Home", "/", [node], "home"),
        page("About", "/about", [], "about"),
        page("Team", "/a/b", [], "team"),
      ],
      "Acme",
    );
    project.codeComponents = [definition];
    return project;
  }

  it("bundles referenced code components and links the script by depth", async () => {
    const result = await staticAdapter.publish(request(codeComponentProject()));
    const runtime = result.files["webfm-code.js"];

    expect(typeof runtime).toBe("string");
    expect(runtime).toContain("code_hero");
    expect(runtime).toContain("data-wfm-code");

    const home = result.files["index.html"] as string;
    expect(home).toContain('data-wfm-code="code_hero"');
    expect(home).toContain('<script defer src="webfm-code.js"></script>');
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-code.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-code.js"></script>',
    );
  });

  it("does not emit the runtime when the project has no code components", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["webfm-code.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-code.js");
  });

  it("links the runtime relative to route depth", () => {
    expect(relativeCodeScriptHref(0)).toBe("webfm-code.js");
    expect(relativeCodeScriptHref(1)).toBe("../webfm-code.js");
    expect(relativeCodeScriptHref(2)).toBe("../../webfm-code.js");
  });
});

describe("static adapter dynamic pages", () => {
  interface DynamicProject {
    project: Project;
    page: Page;
    collectionId: string;
    titleFieldId: string;
    slugFieldId: string;
  }

  /** A Home page plus an /articles/:slug template with one item per slug. */
  function dynamicProject(
    slugs: string[] = ["first", "second"],
    titles: string[] = ["First article", "Second article"],
  ): DynamicProject {
    const project = createProject({ name: "Acme", now: NOW });
    const collectionId = addCollection(project, { id: "collection_articles", name: "Articles" });
    const collection = project.collections.find(
      (candidate) => candidate.id === collectionId,
    )!;
    const titleFieldId = collection.fields.find((field) => field.name === "Title")!.id;
    const slugFieldId = collection.slugFieldId!;

    for (let index = 0; index < slugs.length; index += 1) {
      const itemId = addCollectionItem(project, { collectionId });
      setCollectionItemValue(project, {
        collectionId,
        itemId,
        fieldId: titleFieldId,
        value: titles[index] ?? "",
      });
      setCollectionItemValue(project, {
        collectionId,
        itemId,
        fieldId: slugFieldId,
        value: slugs[index]!,
      });
    }

    const pageId = addCollectionPage(project, { collectionId, path: "/articles/:slug" });
    const page = project.pages.find((candidate) => candidate.id === pageId)!;
    const headline = createText({
      id: "node_cms_title",
      name: "Title",
      content: "Authored title",
    });
    headline.cmsBinding = { collectionId, fieldId: titleFieldId };
    page.root.children.push(headline);

    return { project, page, collectionId, titleFieldId, slugFieldId };
  }

  it("publishes one route per item with that item's bound text", async () => {
    const { project } = dynamicProject();

    const result = await staticAdapter.publish(request(project));
    const first = result.files["articles/first/index.html"] as string;
    const second = result.files["articles/second/index.html"] as string;

    expect(first).toContain("First article");
    expect(first).not.toContain("Second article");
    expect(first).not.toContain("Authored title");
    expect(second).toContain("Second article");
    expect(second).not.toContain("First article");
  });

  it("slugifies the slug field value", async () => {
    const { project } = dynamicProject(["First Article!"], ["First article"]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["articles/first-article/index.html"]).toContain("First article");
  });

  it("builds the stylesheet once for the template, not once per item", async () => {
    const { project } = dynamicProject();

    const result = await staticAdapter.publish(request(project));
    const css = result.files["styles.css"] as string;

    // One `.wfm-page` rule per page: Home plus one template contribution.
    expect(css.match(/\.wfm-page \{/g) ?? []).toHaveLength(2);
    expect(css).toContain(`.wfm-node_cms_title`);
  });

  it("publishes the template once with a fallback route for an empty collection", async () => {
    const { project } = dynamicProject([], []);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["articles/item/index.html"]).toContain("Authored title");
    expect(result.files["articles/first/index.html"]).toBeUndefined();
  });
});
describe("static adapter pointer runtime", () => {
  function pointerNode(id: string, trigger: "press" | "drag"): SceneNode {
    const card = createFrame({ id, name: "Card" });
    const interaction: Interaction = {
      id: `i_${trigger}`,
      trigger,
      effect: "scale",
      direction: "up",
      duration: 300,
      delay: 0,
      easing: "ease",
    };
    card.interactions = [interaction];
    return card;
  }

  it("does not emit the runtime without press or drag", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["webfm-pointer.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-pointer.js");
  });

  it("emits the runtime, attributes, rules and depth-relative links", async () => {
    const project = projectWithPages([
      page("Home", "/", [pointerNode("node_press", "press")], "home"),
      page("About", "/about", [pointerNode("node_drag", "drag")], "about"),
      page("Team", "/a/b", [], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const runtime = result.files["webfm-pointer.js"] as string;

    expect(runtime).toContain("data-wfm-press");
    expect(runtime).toContain("data-wfm-drag");
    expect(runtime).toContain('classList.add("wfm-pressed")');
    expect(runtime).toContain('classList.add("wfm-dragging")');
    expect(result.files["index.html"]).toContain('data-wfm-press="i_press"');
    expect(result.files["index.html"]).toContain(
      '<script defer src="webfm-pointer.js"></script>',
    );
    expect(result.files["about/index.html"]).toContain('data-wfm-drag="i_drag"');
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-pointer.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-pointer.js"></script>',
    );
    expect(result.files["styles.css"]).toContain('.wfm-node_press.wfm-pressed');
    expect(result.files["styles.css"]).toContain('.wfm-node_drag.wfm-dragging');
  });
});

describe("static adapter site settings", () => {
  it("publishes the title, description, favicon and social image", async () => {
    const home = page("Home", "/", [textNode("node_home", "Home")], "home");
    home.customHeadCode = '<meta name="page" content="yes">';
    home.customBodyCode = "<script>window.page = true;</script>";
    home.transition = {
      effect: "fade",
      direction: "down",
      duration: 400,
      easing: "ease",
    };
    const project = projectWithPages(
      [home, page("About", "/about", [textNode("node_about", "About")], "about")],
      "Acme",
    );
    const logo: Asset = { ...LOGO, id: "asset_site_icon", name: "icon.png" };
    project.assets = [logo];
    project.siteSettings = {
      title: "Acme Showcase",
      description: "A test site",
      faviconAssetId: logo.id,
      ogImageAssetId: logo.id,
      siteUrl: "https://example.com",
      customHeadCode: '<meta name="custom" content="yes">',
      customBodyCode: "<script>window.custom = true;</script>",
      robotsTxt: "User-agent: *\nAllow: /",
    };
    const iconResolver: AssetResolver = {
      async resolve(assetId) {
        if (assetId !== logo.id) return null;
        return {
          path: "assets/icon.png",
          mimeType: "image/png",
          bytes: new Uint8Array([1, 2, 3]),
        };
      },
    };

    const result = await staticAdapter.publish(request(project, iconResolver));
    const html = result.files["index.html"] as string;

    expect(html).toContain("<title>Home — Acme Showcase</title>");
    expect(html).toContain('<meta name="description" content="A test site">');
    expect(html).toContain('<link rel="icon" href="/assets/icon.png">');
    expect(html).toContain('<meta property="og:title" content="Home — Acme Showcase">');
    expect(html).toContain('<meta property="og:description" content="A test site">');
    expect(html).toContain(
      '<meta property="og:image" content="https://example.com/assets/icon.png">',
    );
    expect(html).toContain('<meta name="custom" content="yes">');
    expect(html).toContain("<script>window.custom = true;</script>");
    expect(html).toContain('<meta name="page" content="yes">');
    expect(html).toContain("<script>window.page = true;</script>");
    expect(html.indexOf('<meta name="custom"')).toBeLessThan(
      html.indexOf('<meta name="page"'),
    );
    const aboutHtml = result.files["about/index.html"] as string;
    expect(aboutHtml).not.toContain('<meta name="page" content="yes">');
    expect(aboutHtml).not.toContain("<script>window.page = true;</script>");
    expect(html).toContain("@keyframes wfm-page-enter");
    expect(html).toContain(".wfm-page { animation: wfm-page-enter 400ms ease 0ms both; }");
    expect(aboutHtml).not.toContain("@keyframes wfm-page-enter");
    expect(result.files["robots.txt"]).toBe("User-agent: *\nAllow: /");
  });

  it("falls back to the project name and skips empty meta tags", async () => {
    const project = projectWithPages(
      [page("Home", "/", [textNode("node_home", "Home")], "home")],
      "Acme",
    );

    const result = await staticAdapter.publish(request(project));
    const html = result.files["index.html"] as string;

    expect(html).toContain("<title>Home — Acme</title>");
    expect(html).not.toContain('name="description"');
    expect(html).not.toContain('rel="icon"');
    expect(html).not.toContain('property="og:');
  });
});

describe("static adapter condition runtime", () => {
  function conditionedNode(): SceneNode {
    const card = createFrame({ id: "node_card", name: "Card" });
    card.interactions = [
      {
        id: "i_hover",
        trigger: "hover",
        effect: "scale",
        direction: "down",
        duration: 300,
        delay: 0,
        easing: "ease",
        conditions: [{ id: "c1", type: "url-param", name: "promo", value: "1" }],
      },
    ];
    return card;
  }

  it("does not emit the runtime when no interaction has conditions", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["webfm-conditions.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-conditions.js");
  });

  it("emits the runtime once and links it relative to route depth", async () => {
    const project = projectWithPages([
      page("Home", "/", [conditionedNode()], "home"),
      page("About", "/about", [], "about"),
      page("Team", "/a/b", [], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const runtime = result.files["webfm-conditions.js"] as string;

    expect(runtime).toContain("__wfmConditionsReady = true");
    expect(runtime).toContain('querySelectorAll("[data-wfm-conditions]")');
    expect(result.files["index.html"]).toContain(
      '<script defer src="webfm-conditions.js"></script>',
    );
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-conditions.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-conditions.js"></script>',
    );
    const home = result.files["index.html"] as string;
    expect(home).toContain("__wfmConditionsReady");
    expect(home).toContain("data-wfm-conditions=");
    expect(result.files["styles.css"]).toContain(".wfm-hover-met");
  });
});

describe("static adapter overlay runtime", () => {
  function overlayPage(): Page {
    const overlay = createFrame({ id: "node_overlay", name: "Modal" });
    overlay.overlay = {
      position: "center",
      backdrop: true,
      closeOnEscape: true,
      effect: "fade",
      duration: 300,
      easing: "ease",
    };
    const source = createFrame({ id: "node_source", name: "Open" });
    source.interactions = [
      {
        id: "i_open",
        trigger: "tap",
        effect: "show-overlay",
        direction: "down",
        duration: 300,
        delay: 0,
        easing: "ease",
        targetNodeId: "node_overlay",
      },
    ];
    return page("Home", "/", [source, overlay], "home");
  }

  it("does not emit the runtime when the project has no overlays", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);

    const result = await staticAdapter.publish(request(project));

    expect(result.files["webfm-overlays.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-overlays.js");
  });

  it("emits the runtime once and links it relative to route depth", async () => {
    const project = projectWithPages([
      overlayPage(),
      page("About", "/about", [], "about"),
      page("Team", "/a/b", [], "team"),
    ]);

    const result = await staticAdapter.publish(request(project));
    const runtime = result.files["webfm-overlays.js"] as string;

    expect(runtime).toContain("__wfmOverlayReady = true");
    expect(runtime).toContain('querySelectorAll("[data-wfm-show-overlay]")');
    expect(runtime).toContain("wfm-overlay-closing");
    expect(runtime).toContain("event.key !== \"Tab\"");
    expect(runtime).toContain("lockScroll");
    expect(runtime).toContain("window.scrollTo(saved.x, saved.y)");
    expect(result.files["index.html"]).toContain(
      '<script defer src="webfm-overlays.js"></script>',
    );
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-overlays.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-overlays.js"></script>',
    );
    const home = result.files["index.html"] as string;
    expect(home).toContain("__wfmOverlayReady");
    expect(home).toContain('data-wfm-overlay="node_overlay"');
    expect(result.files["styles.css"]).toContain(".wfm-overlay {");
  });
});

describe("static adapter Set variant runtime", () => {
  function variantProject(): Project {
    const component = createComponentDefinition({
      id: "component_card",
      name: "Card",
      root: createFrame({ id: "node_default_root", name: "Default" }),
    });
    component.variants.push({
      id: "variant_alt",
      name: "Alt",
      root: createFrame({ id: "node_alt_root", name: "Alt" }),
    });
    const instance = createComponentInstance({
      id: "node_instance",
      componentId: "component_card",
    });
    const source = createFrame({ id: "node_source", name: "Switch" });
    source.interactions = [
      {
        id: "i_switch",
        trigger: "tap",
        effect: "set-variant",
        direction: "down",
        duration: 400,
        delay: 0,
        easing: "ease",
        targetNodeId: "node_instance",
        targetVariantId: "variant_alt",
      },
    ];
    const project = projectWithPages([
      page("Home", "/", [source, instance], "home"),
    ]);
    project.components = [component];
    return project;
  }

  it("does not emit the runtime when there are no Set variant effects", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
    ]);
    const result = await staticAdapter.publish(request(project));
    expect(result.files["webfm-variants.js"]).toBeUndefined();
    expect(result.files["index.html"]).not.toContain("webfm-variants.js");
  });

  it("emits the runtime once and links it relative to route depth", async () => {
    const project = variantProject();
    project.pages.push(page("About", "/about", [], "about"));
    project.pages.push(page("Team", "/a/b", [], "team"));

    const result = await staticAdapter.publish(request(project));
    const runtime = result.files["webfm-variants.js"] as string;

    expect(runtime).toContain("__wfmVariantReady = true");
    expect(runtime).toContain('querySelectorAll("[data-wfm-set-variant]")');
    expect(runtime).toContain("IntersectionObserver");
    expect(result.files["index.html"]).toContain(
      '<script defer src="webfm-variants.js"></script>',
    );
    expect(result.files["about/index.html"]).toContain(
      '<script defer src="../webfm-variants.js"></script>',
    );
    expect(result.files["a/b/index.html"]).toContain(
      '<script defer src="../../webfm-variants.js"></script>',
    );
    const home = result.files["index.html"] as string;
    expect(home).toContain("__wfmVariantReady");
    expect(home).toContain('data-wfm-variant-target="node_instance"');
    expect(result.files["styles.css"]).toContain(".wfm-variant {");
  });
});

describe("static adapter redirects", () => {
  it("emits meta-refresh pages and leaves real pages alone", async () => {
    const project = projectWithPages([
      page("Home", "/", [textNode("node_home", "Home")], "home"),
      page("About", "/about", [textNode("node_about", "About")], "about"),
    ]);
    project.siteSettings.redirects = [
      { id: "r1", from: "/old", to: "/" },
      { id: "r2", from: "/old/deep", to: "/about" },
      { id: "r3", from: "/about", to: "/" },
      { id: "r4", from: "", to: "/x" },
      { id: "r5", from: "/same", to: "/same" },
      { id: "r6", from: "/../etc", to: "/" },
    ];

    const result = await staticAdapter.publish(request(project));

    const redirect = result.files["old/index.html"] as string;
    expect(redirect).toContain('<meta http-equiv="refresh" content="0; url=/">');
    expect(redirect).toContain('rel="canonical"');
    expect(redirect).toContain("Redirecting");

    expect(result.files["old/deep/index.html"]).toContain("url=/about");
    expect(result.files["about/index.html"]).toContain("node_about");
    expect(result.files["about/index.html"]).not.toContain("Redirecting");
    expect(result.files["x/index.html"]).toBeUndefined();
    expect(result.files["same/index.html"]).toBeUndefined();
    expect(result.files["etc/index.html"]).toBeUndefined();
  });
});
