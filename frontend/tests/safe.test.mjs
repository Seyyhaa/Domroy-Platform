import assert from "node:assert/strict"
import { test } from "node:test"
import { contactHref, hasCode, isContact, safeNext } from "../src/lib/safe.ts"

test("finds HTML and script code, and leaves normal text alone", () => {
  for (const bad of ["<script>", "<img src=x onerror=alert(1)>", "</p>", "<!--", "javascript:alert(1)", "data:text/html,x"]) assert.ok(hasCode(bad), bad)
  for (const ok of ["Shop < 100 m²", "I <3 this", "5 > 4", "Java coffee", "ផ្ទះអាជីវកម្ម"]) assert.ok(!hasCode(ok), ok)
})

test("takes only an email or a phone number as a contact", () => {
  for (const ok of ["012 345 678", "+855 12-345-678", "a.b+c@mail.com.kh"]) assert.ok(isContact(ok), ok)
  for (const bad of ["a@b.co?bcc=x@y.z", "javascript:alert(1)//a@b.co", "call me"]) assert.ok(!isContact(bad), bad)
})

test("a contact can't add anything to the email", () => {
  assert.equal(contactHref("a@b.co", "Hi & bye", "x"), "mailto:a@b.co?subject=Hi%20%26%20bye&body=x")
  assert.equal(new URL(contactHref("a@b.co?bcc=x@y.z&body=evil", "s", "b")).searchParams.get("bcc"), null)
  assert.equal(contactHref("+855 12-345", "s", "b"), "tel:+85512345")
})

test("after signing in, people stay on this website", () => {
  assert.equal(safeNext("/explore?layer=clinic&hex=88#x"), "/explore?layer=clinic&hex=88#x")
  for (const bad of [null, "", "explore", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/.//evil.com", "/a/..//evil.com", "javascript:alert(1)"])
    assert.equal(safeNext(bad), "/explore", JSON.stringify(bad))
})
