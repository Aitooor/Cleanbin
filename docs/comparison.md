# Choosing a paste workflow

| If your priority is… | Start with | What to check |
| --- | --- | --- |
| Guest snippets and managed team accounts on one instance | [Cleanbin](../README.md) | Set quotas in the dashboard. Browser encryption is opt-in. The raw curl example sends unencrypted content to the application. |
| Browser encryption as the default sharing model | [PrivateBin](https://github.com/PrivateBin/PrivateBin#readme) | Test the key-bearing link in your messaging client and review the project's trust model. |
| A dedicated terminal client for a Haste server | [Haste client](https://github.com/toptal/haste-client#readme) | Check server URL and token requirements for your deployment. Cleanbin uses a different HTTP interface. |

This compares workflows rather than benchmark results. Test with disposable snippets. A private access policy and browser-side encryption protect against different risks. Never paste production credentials.
