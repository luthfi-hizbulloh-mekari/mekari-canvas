import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: { createTransport: mail.createTransport },
}));

import { allowEmailCodeSend, deliverEmailCode } from "@/lib/email-code";

const smtp = { user: "canvas.sender@gmail.com", appPassword: "app-password" };
const canvasUrl = "https://canvas.example.com";

describe("Email code delivery", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mail.createTransport.mockReturnValue({ sendMail: mail.sendMail });
    mail.sendMail.mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends the agreed email, plain text and HTML, to a Mekari address over Gmail SMTP", async () => {
    await deliverEmailCode(
      { email: "Someone@Mekari.com", otp: "482913", type: "sign-in" },
      { canvasUrl, smtp }
    );

    expect(mail.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: smtp.user, pass: smtp.appPassword },
        connectionTimeout: 10_000,
        socketTimeout: 10_000,
      })
    );
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    const message = mail.sendMail.mock.calls[0][0];
    expect(message.from).toEqual({ name: "Canvas sign-in", address: smtp.user });
    expect(message.to).toBe("someone@mekari.com");
    expect(message.subject).toBe("482913 is your Canvas code");
    expect(message.text).toContain("482913");
    expect(message.text).toContain(canvasUrl);
    expect(message.text).toContain("expires in 5 minutes");
    expect(message.text).toContain("If you didn't ask for this code, ignore this email.");
    expect(message.html).toContain("482913");
    expect(message.html).toContain(canvasUrl);
    expect(message.html).toContain("5&nbsp;minutes");
    expect(message.html).toContain(">Canvas</td>");
    expect(message.html).not.toMatch(/Mekari|<a\b|<img\b|<link\b|@import|https?:\/\/(?!canvas\.example\.com)/i);
  });

  it("escapes the requesting URL in the HTML version", async () => {
    await deliverEmailCode(
      { email: "someone@mekari.com", otp: "482913", type: "sign-in" },
      { canvasUrl: 'https://evil.example/"><img src=x>', smtp }
    );

    const html = mail.sendMail.mock.calls[0][0].html as string;
    expect(html).not.toContain("<img");
    expect(html).toContain("&quot;&gt;&lt;img src=x&gt;");
  });

  it("drops addresses outside @mekari.com", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    await deliverEmailCode(
      { email: "someone@gmail.com", otp: "482913", type: "sign-in" },
      { canvasUrl, smtp }
    );
    await deliverEmailCode(
      { email: "someone@gmail.com", otp: "482913", type: "sign-in" },
      { canvasUrl, smtp: null }
    );

    expect(mail.sendMail).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it("drops every type other than sign-in", async () => {
    for (const type of ["email-verification", "forget-password", "change-email"]) {
      await deliverEmailCode(
        { email: "someone@mekari.com", otp: "482913", type },
        { canvasUrl, smtp }
      );
    }

    expect(mail.sendMail).not.toHaveBeenCalled();
  });

  it("logs the code instead of sending when there are no SMTP credentials", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    await deliverEmailCode(
      { email: "someone@mekari.com", otp: "482913", type: "sign-in" },
      { canvasUrl, smtp: null }
    );

    expect(mail.createTransport).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith(expect.stringContaining("482913"));
  });

  it("logs a failed send without the code and does not throw", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    mail.sendMail.mockRejectedValue(new Error("Invalid login"));

    await expect(
      deliverEmailCode(
        { email: "someone@mekari.com", otp: "482913", type: "sign-in" },
        { canvasUrl, smtp }
      )
    ).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith(expect.stringContaining("Invalid login"));
    const logged = [...error.mock.calls, ...info.mock.calls].flat().join(" ");
    expect(logged).not.toContain("482913");
  });
});

describe("per-address Email code limit", () => {
  function fakeIncrement() {
    const counts = new Map<string, number>();
    const increment = vi.fn(async (key: string, _ttl: number) => {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    });
    return increment;
  }

  it("refuses the 4th request for an address in a window", async () => {
    const increment = fakeIncrement();
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await allowEmailCodeSend("Someone@Mekari.com", increment));
    }

    expect(results).toEqual([true, true, true, false]);
    expect(increment).toHaveBeenCalledWith("email-code-sends:someone@mekari.com", 60);
  });

  it("counts each address separately", async () => {
    const increment = fakeIncrement();
    for (let i = 0; i < 3; i++) await allowEmailCodeSend("one@mekari.com", increment);

    await expect(allowEmailCodeSend("two@mekari.com", increment)).resolves.toBe(true);
  });

  it("doesn't count addresses outside @mekari.com", async () => {
    const increment = fakeIncrement();
    for (let i = 0; i < 5; i++) {
      await expect(allowEmailCodeSend("someone@gmail.com", increment)).resolves.toBe(true);
    }
    await expect(allowEmailCodeSend(undefined, increment)).resolves.toBe(true);

    expect(increment).not.toHaveBeenCalled();
  });

  it("allows every request when there is no auth storage", async () => {
    await expect(allowEmailCodeSend("someone@mekari.com", undefined)).resolves.toBe(true);
  });
});
