import { describe, expect, it } from "vitest";
import {
  buildMarketingOffers,
  classifyPartModuleNode,
  extractReplacedModules,
  normalizeModuleNode,
} from "../repair-modules";

describe("repair-modules classification", () => {
  it("keeps a reported screen issue separate from a documented part", () => {
    for(const issueText of ["Заміна дисплея", "Тріщина на дисплеї"]) {
      expect(extractReplacedModules({partsRows: [], issueText})[0]).toMatchObject({node:"display", reportedOnly:true});
    }
    const [part] = extractReplacedModules({partsRows:[{quantity:1, parts:{type:"display",name:"Redmi Note 12 4G",origin_type:null}}]});
    expect(part.node).toBe("display");
    expect(part.reportedOnly).toBeFalsy();
  });

  it("classifies UnlockTool + Desk with default type='screen' as software", () => {
    const modules = extractReplacedModules({
      partsRows: [
        {
          quantity: 1,
          parts: {
            name: "UnlockTool + Desk",
            type: "screen",
            origin_type: null,
          },
        },
      ],
      issueText: "FRP прошивка",
    });

    expect(modules).toHaveLength(1);
    expect(modules[0].node).toBe("software");
    expect(modules[0].node_label).toBe("Програмні роботи / ПЗ");
  });

  it("prioritizes part name over default warehouse type='screen'", () => {
    expect(
      classifyPartModuleNode({
        partName: "Акумулятор Orig PRC Samsung A35",
        partType: "screen",
      })
    ).toBe("battery");

    expect(
      classifyPartModuleNode({
        partName: "SUB BOARD Infinix Hot 40",
        partType: "screen",
      })
    ).toBe("charging_port");

    expect(
      classifyPartModuleNode({
        partName: "Компонентний Ремонт CPU",
        partType: "screen",
      })
    ).toBe("board");

    expect(
      classifyPartModuleNode({
        partName: "Кришка M135",
        partType: "screen",
      })
    ).toBe("back_glass");

    expect(
      classifyPartModuleNode({
        partName: "Доставка",
        partType: "screen",
      })
    ).toBe("other");

    expect(
      classifyPartModuleNode({
        partName: "Samsung A14 5g Дисплей",
        partType: "screen",
      })
    ).toBe("display");
  });

  it("classifies issue text accurately when no parts are attached", () => {
    expect(normalizeModuleNode("Розблокування MI аккаунту")).toBe("software");
    expect(normalizeModuleNode("Встановлення Windows 11")).toBe("software");
    expect(normalizeModuleNode("Поглиблена діагностика основної плати/ CPU REBALL")).toBe("board");
    expect(normalizeModuleNode("Після вологи")).toBe("board");
    expect(normalizeModuleNode("Роз'єм зарядки/ Нижня плата")).toBe("charging_port");
    expect(normalizeModuleNode("Заправка картриджів")).toBe("other");
  });

  it("uses issue context when part name is only a model code", () => {
    expect(
      classifyPartModuleNode({
        partName: "A055",
        partType: "screen",
        issueText: "Заміна АКБ",
      })
    ).toBe("battery");
  });

  it("builds software-specific marketing offers when node is software", () => {
    const marketing = buildMarketingOffers({
      passportType: "repair",
      deviceTitle: "Infinix Smart 8",
      replacedNodes: ["software"],
    });
    expect(marketing.content_version).toBe(2);
    expect(marketing.headline).toContain("налаштування");
    expect(marketing.subcopy).toContain("Infinix Smart 8");
    expect(marketing.promo_code).toBe("");
  });
});
