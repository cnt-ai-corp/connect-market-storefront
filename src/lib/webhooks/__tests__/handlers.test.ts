// @vitest-environment node
import type { WebhookEvent } from "@spree/sdk/webhooks";
import { createElement, type ReactElement } from "react";
import { render } from "react-email";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("@/lib/emails/send", () => ({ sendEmail }));
vi.mock("@/lib/data/store", () => ({
  getStore: async () => ({ name: "Connect Market" }),
}));

import { DataRequestConfirmationEmail } from "@/lib/emails/data-request-confirmation";
import { OrderCanceledEmail } from "@/lib/emails/order-canceled";
import { PasswordResetEmail } from "@/lib/emails/password-reset";
import { ShipmentShippedEmail } from "@/lib/emails/shipment-shipped";
import { handleOrderPlaced } from "@/lib/webhooks/handlers";

/** The visible words. A broken message renders as its key, so look for those. */
async function textOf(email: ReactElement): Promise<string> {
  const html = await render(email);
  expect(html).toContain('lang="ru"');
  const text = html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ");
  expect(text).not.toMatch(
    /emails\.|orderCanceled\.|shipment\.|passwordReset\.|dataRequest\./,
  );
  return text;
}

describe("order emails", () => {
  beforeEach(() => {
    sendEmail.mockClear();
  });

  it("are written in the order's language, subject included", async () => {
    await handleOrderPlaced({
      id: "evt_ru",
      name: "order.placed",
      data: {
        number: "R1001",
        email: "buyer@example.com",
        locale: "ru",
        currency: "RUB",
        item_total: "1000.00",
        delivery_total: "0.00",
        discount_total: "0.00",
        tax_total: "0.00",
        total: "1000.00",
        shipping_address: { full_name: "Анна Иванова" },
        items: [
          {
            name: "Футболка",
            slug: "tee",
            quantity: 2,
            price: "500.00",
            currency: "RUB",
            total: "1000.00",
          },
        ],
      },
    } as unknown as WebhookEvent<"order.placed">);

    const email = sendEmail.mock.calls[0][0];
    expect(email.subject).toBe("Connect Market: заказ № R1001 подтверждён");

    const text = await textOf(email.react);
    expect(text).toContain("Спасибо за заказ, Анна!");
    expect(text).toContain("Ваш заказ");
    expect(text).toContain("Промежуточный итог");
    expect(text).toContain("Кол-во: 2");
    // Zero discount and tax rows stay hidden with Russian money formatting.
    expect(text).not.toContain("Скидка");
    expect(text).not.toContain("Налог");
    expect(text).not.toMatch(/Order|Thanks|Subtotal|Qty|Shipping/);
  });

  it.each([
    [
      "canceled order",
      createElement(OrderCanceledEmail, {
        locale: "ru",
        orderNumber: "R1001",
        customerName: "Анна",
        items: [],
        displayTotal: "1 000,00 ₽",
      }),
      "Здравствуйте, Анна! Ваш заказ",
    ],
    [
      "shipment",
      createElement(ShipmentShippedEmail, {
        locale: "ru",
        orderNumber: "R1001",
        customerName: "Анна",
        shipments: [
          {
            number: "H1",
            tracking: "TRACK1",
            tracking_url: null,
            delivery_method_name: "СДЭК",
            display_cost: "0,00 ₽",
            items: [{ name: "Футболка", quantity: 1 }],
          },
        ],
      }),
      "Хорошие новости",
    ],
    [
      "password reset",
      createElement(PasswordResetEmail, {
        locale: "ru",
        resetUrl: "https://shop.example/reset",
      }),
      "Сбросить пароль",
    ],
    [
      "data request",
      createElement(DataRequestConfirmationEmail, {
        locale: "ru",
        kind: "erasure",
        confirmUrl: "https://shop.example/confirm",
      }),
      "Подтвердите запрос на удаление данных",
    ],
  ])("writes the %s email in Russian", async (_name, email, phrase) => {
    expect(await textOf(email)).toContain(phrase);
  });
});
