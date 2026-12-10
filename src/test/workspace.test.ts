import { describe, it, expect } from "vitest";
import { roleFor } from "@/lib/workspace.server";

const google = (email: string) => ({ provider: "google", identity_data: { email } });

describe("Workspace access", () => {
  it("recognises the owner and the partner", () => {
    expect(roleFor([google("nullspectre97@gmail.com")])).toBe("partner");
    expect(roleFor([google("brilliancedlamini123456@gmail.com")])).toBe("owner");
  });
  it("turns away everyone else", () => {
    expect(roleFor([google("someone@gmail.com")])).toBeNull();
    expect(roleFor([])).toBeNull();
  });
  it("rejects accounts that also allow a non-Google login", () =>
    expect(
      roleFor([google("nullspectre97@gmail.com"), { provider: "email", identity_data: {} }]),
    ).toBeNull());
});
