# ABHA Seva — WhatsApp bot

Text your ABHA number to a WhatsApp number. The bot replies with a **Choose an option** pick-list:

- Get OPD token
- Book appointment (department → time → confirmation)
- Medical history
- My medicines
- My schemes, and all health schemes for information
- Ration card
- Family members
- Hospitals & helplines

Demo ABHA numbers: `91-4021-7735-0019` (Santosh), `91-4021-7735-0027` (Meena), `91-4021-7735-0035` (Gangadhar). The last 4 digits also work. Typing `1`–`9`, `menu`, `token`, `book`, `history` or `schemes` works too. All records are made up for a design prototype.

## Why WhatsApp and not SMS

Plain SMS can't show a pick-list, only "Reply 1 for…". Sending bulk SMS in India also needs TRAI DLT registration. WhatsApp's list message is the real drop-down, and Meta gives you a free test number.

## Set it up (about 15 minutes, free)

### 1. Host the bot on Val Town

1. Sign up at **val.town** (Google or GitHub login).
2. Create a **new val**, choose type **HTTP**, delete the sample code and paste all of `bot.js`. Save.
3. Copy the val's web URL. It looks like `https://yourname--abhaseva.web.val.run`. Opening it should say *ABHA Seva bot is running.*

### 2. Get a WhatsApp test number from Meta

1. Go to **developers.facebook.com** and choose **My Apps → Create app**. Pick the use case **Connect with customers through WhatsApp** and follow the steps (it creates a business portfolio if you don't have one).
2. Open **WhatsApp → API Setup**. Note the **Phone number ID** and click **Generate access token**.
3. Under **To**, add **your own WhatsApp number** and enter the code WhatsApp sends you.

### 3. Connect the two

1. In Val Town, open the val's **Environment variables** and add:
   - `WA_TOKEN`: the access token
   - `WA_PHONE_ID`: the phone number ID
   - `WA_VERIFY_TOKEN`: any word you choose, e.g. `abha-seva-2026`
2. In Meta, go to **WhatsApp → Configuration → Webhook → Edit**:
   - **Callback URL**: your val URL
   - **Verify token**: the same word
   - Click **Verify and save**. Then under **Webhook fields**, click **Manage** and subscribe to **messages**.

### 4. Try it

On the **API Setup** page, click **Send message** once. It sends a "Hello World" to your phone and opens the chat. Reply to that chat with `hi` or an ABHA number.

**Note:** The temporary token expires after 24 hours. To keep the bot running, create a permanent token under **Business settings → Users → System users → Generate token**, with the `whatsapp_business_messaging` permission, and paste it into `WA_TOKEN`.

## Test without a phone

```
node whatsapp-bot/test.mjs
```

This simulates Meta's webhook calls, prints every reply, and checks WhatsApp's size limits.
