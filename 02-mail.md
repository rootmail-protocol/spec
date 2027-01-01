# RM-02: Rootmail

Status: **draft** · Needs: [RM-01](01-name-record.md)

This document defines how mail clients exchange messages between Handshake
names over Nostr: where to deliver, what a message looks like, and how a
reader knows who sent it.

Messages are standard Nostr private messages
([NIP-17](https://github.com/nostr-protocol/nips/blob/master/17.md)). Rootmail
adds the address, proven by the Handshake name, and the few conventions that
make those messages work as mail.

The words MUST, SHOULD and MAY are used as in
[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).

## 1. Overview

1. The sender resolves `hi@yourname` with [RM-01](01-name-record.md) and
   gets a public key and inbox relays.
2. The sender encrypts the message to that key and sends it to those relays.
3. The recipient signs in to their relays, fetches the message and opens it.
4. The recipient resolves the address the message claims to come from, and
   checks that it names the key that signed the message.

A client supports Rootmail if it follows every MUST in sections 2 to 6.
Section 7 is optional.

## 2. The inbox

The inbox is the list of relays where an address receives mail. It does the job
of an `MX` record in email. An owner can publish it in two places:

- **In the name record**, with the `inbox` key. It comes with the name's own
  proof, and the sender needs no other lookup.
- **In a relay list**, a kind `10050` event signed by the address's key, as in
  [NIP-17](https://github.com/nostr-protocol/nips/blob/master/17.md). An
  application can publish it for the owner, without changing the name record.

```
hi._nostr.yourname.  TXT  "v=nostr1;pk=<public key>;inbox=wss://nos.lol,wss://relay.example.com"
```

**The owner:**

- MUST publish the inbox in at least one of the two, and SHOULD use the name
  record when they can. A relay list can be missing, out of date or held back by
  the relays that keep it, and whoever steals the key can change it.
- SHOULD publish the same list in both, so that NIP-17 apps that don't know
  Rootmail can deliver too.
- MUST list one to three relays, and SHOULD list at least two, since a relay
  can lose messages or be offline.
- SHOULD use `wss://`.
- SHOULD include one relay with an ordinary internet address. A relay at a
  Handshake name (`wss://ona.yourname`) can only be reached by senders that
  resolve Handshake names.

**The sender** finds the inbox in this order:

1. The `inbox` list of the resolved record.
2. If it is empty, the `relay` tags of the key's newest kind `10050` event,
   looked for on the record's `relays` and on the [lookup relays](#lookup-relays).
   The sender MUST check the event's signature and author.
3. If that is empty too, the message can't be delivered. The sender MUST say
   so, and MUST NOT guess a relay.

The sender MUST NOT sign in to a relay for this lookup, since that would show
the relay who is about to write to whom.

**The owner's application:**

- MUST read mail from the relays that this order gives for the owner's address,
  so that it looks where senders deliver.
- SHOULD warn the owner if the record and the relay list differ, or if there is
  no inbox in either.
- When it publishes a relay list, MUST send it to the lookup relays and to the
  record's `relays`, if there are any. It MUST NOT replace a list that another
  application made without asking the owner.

### Lookup relays

Senders and owners have to use the same relays for relay lists, or a sender
won't find them. Until there is a better way, these are:

- `wss://relay.primal.net`
- `wss://relay.snort.social`

Applications MAY use others as well. These relays learn that someone looked up a
key, which an `inbox` in the name record avoids.

## 3. The message

A message is a NIP-17 kind `14` event, unsigned (a "rumor"):

```json
{
  "id": "<event id>",
  "pubkey": "<sender's key>",
  "created_at": 1798700000,
  "kind": 14,
  "tags": [
    ["p", "<recipient's key>", "wss://nos.lol"],
    ["p", "<copied recipient's key>", "wss://nos.lol", "cc"],
    ["e", "<id of the message this answers>"],
    ["subject", "Lunch on Friday"],
    ["nip05", "ana@ismael"]
  ],
  "content": "Are you free at one?"
}
```

| Tag | Required | Meaning |
|---|---|---|
| `p` | yes, one per visible recipient | The key, a relay hint, and `cc` for a copied recipient. The hint is empty (`""`) if there is a `cc` but no relay. |
| `nip05` | yes | The sender's own address. It is a claim, checked as in [section 5](#5-who-sent-it). |
| `subject` | no | The subject, plain text. |
| `e` | in replies | The `id` of the message being answered. |

- `content` is plain text. Clients MAY show Markdown in it as formatting. They
  MUST NOT render HTML from it.
- `created_at` is the real time of sending. Only the recipients see it.
- Readers MUST ignore tags they don't know.
- A message without a `nip05` tag is still a valid message, from an app that
  doesn't know Rootmail. Section 5 says how to treat it.

**Cc** recipients are ordinary recipients with a mark. Apps that don't know the
mark see one more recipient.

**Bcc** recipients get the same message, with the same `id`, but no `p` tag
names them. A reader whose key isn't in the `p` tags was Bcc'd. Clients SHOULD
warn such a reader before a reply to everyone, since it would reveal them.

## 4. Sending and fetching

### Sending

Before sending, the client MUST resolve every recipient's address, and SHOULD
check that its own address still names the key it signs with. If a known
contact's address now names another key, the client MUST NOT send without
telling the user.

For each recipient, and once more for the sender's own copy:

1. **Seal.** Encrypt the message's JSON with
   [NIP-44](https://github.com/nostr-protocol/nips/blob/master/44.md) to the
   reader's key, and put it in a kind `13` event with no tags, signed with the
   sender's key.
2. **Wrap.** Encrypt the seal's JSON the same way with a new random key, used
   once, and put it in a kind `1059` event signed with that key, whose only
   recipient tag is `["p", "<reader's key>"]`.
3. **Date.** Give the seal and the wrap each a random `created_at` within the
   last two days ([NIP-59](https://github.com/nostr-protocol/nips/blob/master/59.md)),
   so that the stored events don't show the real time.
4. **Deliver.** Send the wrap to every relay in the reader's inbox.

A message counts as delivered to a recipient once at least one of their relays
accepts it. The client MUST tell the user about each recipient that no relay
accepted.

**Signing in to deliver.** Some relays take a message only after the sender signs
in ([NIP-42](https://github.com/nostr-protocol/nips/blob/master/42.md)), which
shows the relay the sender's real key. So the client:

- MUST NOT sign in unless the relay refuses the message with `auth-required`;
- SHOULD first try the recipient's other relays, and MAY leave out the ones that
  require sign-in if another has accepted the message;
- SHOULD let the user choose whether to sign in, and tell them what it reveals.

The message's JSON SHOULD be at most 40,960 bytes. Encrypting twice makes it
larger, and beyond that the seal no longer fits in the 65,535 bytes that NIP-44
implementations traditionally accept. Longer content belongs in a file
([section 7](#7-optional-features)).

Relays can ask for proof of work
([NIP-13](https://github.com/nostr-protocol/nips/blob/master/13.md)) through
`min_pow_difficulty` in their information document
([NIP-11](https://github.com/nostr-protocol/nips/blob/master/11.md)). Clients
SHOULD read it and add that much work to the wrap. They MAY refuse an
unreasonable amount.

### Fetching

The client connects to its own inbox relays, signs in when asked
([NIP-42](https://github.com/nostr-protocol/nips/blob/master/42.md)), and asks
for kind `1059` events with its key in `p`. Wraps carry dates up to two days
old, so a client that asks only for new ones MUST go back at least two days
further.

It MUST drop a wrap when any of these fails:

1. The wrap's id and signature are valid.
2. It decrypts to a kind `13` seal whose id and signature are valid.
3. The seal decrypts to a message whose `pubkey` **is the seal's `pubkey`**.
   Without this check, anyone could write in someone else's name.
4. The message's `id` matches its contents.

The same message can arrive through several relays. Clients MUST treat messages
with the same `id` as one.

### Relays

A relay that serves as an inbox SHOULD:

- accept kind `1059` events from anyone, for the keys it serves, without asking
  the sender to sign in;
- hand them only to the key in their `p` tag, after NIP-42 sign-in;
- limit abuse with proof of work, rate limits or both. It can't filter by
  sender, because the wrap's key is random.

## 5. Who sent it

The seal proves which **key** sent a message. The `nip05` tag claims which
**address** that key belongs to. A client MUST NOT show the claimed address as
the sender until it has checked it:

1. Take the address in the `nip05` tag. If there is none, the client MAY use
   the `nip05` field of the sender's profile (kind `0`).
2. Resolve it with RM-01.
3. If it gives the same key that signed the seal, the sender is **verified**.
   Show the address.

| Result | Treat the sender as |
|---|---|
| Same key | Verified |
| Another key, `no-record`, `ambiguous` or `invalid-address` | Unverified |
| `unreachable`, `resolver-error` or `not-validated` | Not known yet: a sender verified earlier stays so; any other is unverified for now. Try again later. |

- Clients MUST keep mail from unverified senders visibly apart from the rest,
  and SHOULD NOT delete it by themselves.
- Clients SHOULD check verified senders again, about once a day. If the address
  stops naming the key, the sender is unverified again.
- Clients SHOULD limit how many senders they check at a time, so that a flood
  of messages doesn't become a flood of lookups.
- Verified means "this name's owner uses this key". It doesn't mean the sender
  is known or honest. Clients MAY keep verified strangers apart from contacts.

## 6. What Rootmail doesn't hide

Clients MUST NOT promise more than this:

- Relays never see the contents or the subject. They do see who a message is for,
  its approximate size, when it arrives and the IP address it came from.
- The message doesn't show a relay the sender's key, but **a relay that requires
  sign-in to deliver learns it**, and so learns who writes to whom
  ([section 4](#sending)).
- A relay can also guess the sender. For example, if it serves both people, the
  recipient's copy and the sender's own copy arrive together from one IP address.
- Looking up an address tells the resolver, and the name's nameserver, that
  someone is interested in it. A resolver on the same device limits this.
- Checking a sender causes a lookup that the sender's nameserver can see. It
  can reveal that a message was read by some client.
- There is no forward secrecy. Whoever gets a private key can read all the
  messages sent to it that they can still find.
- Deleting is a request. Relays and recipients may keep copies.

## 7. Optional features

A client that offers these SHOULD do it this way. All of them travel sealed and
wrapped like any message.

**Files.** A NIP-17 kind `15` message per file, encrypted with AES-GCM under a
new key for each file. `content` is the `https://` address of the encrypted
file. The tags are NIP-17's (`file-type`, `encryption-algorithm`,
`decryption-key`, `decryption-nonce`, `x`, `ox`, `size`), and also `name`, the
file's name. It carries the same `p`, `subject` and `nip05` tags as the text
it goes with, and an `e` tag with that text's `id`. Clients MUST check the file
against `x` when it is there, and SHOULD ask before downloading a file from an
unverified sender.

**Reactions.** A
[NIP-25](https://github.com/nostr-protocol/nips/blob/master/25.md) kind `7`
event with `e` for the message, sent to everyone visible in it. To take one
back, send a kind `5` event with the reaction's `id` in `e`. It only counts if
it comes from whoever reacted.

## 8. Open questions

These need a decision before version 1:

1. **Which address was it sent to?** `p` tags name keys, not addresses. If
   `hi@yourname` and `work@yourname` share a key, the recipient can't tell
   which one was written to. The address could go in a tag of its own.
2. **Should `nip05` be the tag for the sender's address?** Ona uses it. The
   name suggests an HTTP lookup that Rootmail doesn't do.
3. **Is Markdown part of the standard?** Today it is optional, so a sender
   can't know how a message will look.
4. **Changing keys.** Nothing tells contacts that a new key belongs to the same
   person. For now it looks like a new identity.
5. **Lookup relays.** Two fixed relays are simple, but everyone then depends on
   them. They could be replaced by a way to find where each key keeps its lists,
   such as [NIP-65](https://github.com/nostr-protocol/nips/blob/master/65.md).
