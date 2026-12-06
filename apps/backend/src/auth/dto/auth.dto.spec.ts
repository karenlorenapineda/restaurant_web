import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { LoginDto } from "./login.dto";
import { RegisterDto } from "./register.dto";

const valid = {
  email: "  User@Example.COM ",
  password: "A secure password 42!",
};

describe.each([RegisterDto, LoginDto])("%p validation", (Dto) => {
  it("normalizes valid data without changing the password", async () => {
    const dto = plainToInstance(Dto, valid);
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.email).toBe("user@example.com");
    expect(dto.password).toBe(valid.password);
  });
  it.each([
    { email: "invalid" },
    { email: "" },
    { email: undefined },
    { email: 42 },
    { password: "" },
    { password: undefined },
    { password: 123456789012 },
    { password: "a".repeat(129) },
  ])("rejects invalid fields %p", async (fields) => {
    expect(
      (await validate(plainToInstance(Dto, { ...valid, ...fields }))).length,
    ).toBeGreaterThan(0);
  });
});

it("requires twelve characters for registration but permits existing shorter passwords at login", async () => {
  const input = { ...valid, password: "short" };
  expect(
    (await validate(plainToInstance(RegisterDto, input))).length,
  ).toBeGreaterThan(0);
  expect(await validate(plainToInstance(LoginDto, input))).toHaveLength(0);
});
