const chatBody = document.querySelector("#chat-body");
const welcomeCard = document.querySelector("#welcome-card");
const chatForm = document.querySelector("#chat-form");
const messageInput = document.querySelector("#message-input");
const sendButton = document.querySelector("#send-message");
const newChatButton = document.querySelector("#new-chat-button");
const fileInput = document.querySelector("#file-input");
const fileUploadButton = document.querySelector("#file-upload");
const filePreview = document.querySelector("#file-preview");
const attachmentPreview = document.querySelector("#attachment-preview");
const attachmentName = document.querySelector("#attachment-name");
const emojiButton = document.querySelector("#emoji-button");
const emojiPicker = document.querySelector("#emoji-picker");
const settingsDialog = document.querySelector("#settings-dialog");
const keyForm = document.querySelector("#key-form");
const apiKeyInput = document.querySelector("#api-key-input");
const keyStatus = document.querySelector("#key-status");
const composerStatus = document.querySelector("#composer-status");
const clearKeyButton = document.querySelector("#clear-key-button");
const modelSelect = document.querySelector("#model-select");
const modelLabel = document.querySelector("#model-label");

const API_URL = "https://api.groq.com/openai/v1/chat/completions";
const STORAGE_KEY = "usman-ai-groq-api-key";
const MODEL_STORAGE_KEY = "usman-ai-groq-model";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";
const VISION_MODEL = "qwen/qwen3.8-27b";
const MODEL_LABELS = {
    [DEFAULT_MODEL]: "Groq · Llama 3.3 70B",
    [VISION_MODEL]: "Groq · Qwen 3.8"
};
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const conversation = [];
let attachedImage = null;
let isSending = false;

const emojis = ["😀", "😂", "🥰", "😎", "🤔", "🥺", "😭", "😡", "👍", "🙏", "🔥", "✨", "🎉", "💯", "👀", "🙌"];

function getSavedApiKey() {
    try {
        return window.localStorage.getItem(STORAGE_KEY)?.trim() || "";
    } catch (error) {
        console.error("Could not read the Groq API key:", error);
        throw new Error("Browser storage is unavailable. Allow local storage to use a saved API key.");
    }
}

function getSelectedModel() {
    try {
        const savedModel = window.localStorage.getItem(MODEL_STORAGE_KEY);
        return Object.hasOwn(MODEL_LABELS, savedModel) ? savedModel : DEFAULT_MODEL;
    } catch (error) {
        console.error("Could not read the selected Groq model:", error);
        return DEFAULT_MODEL;
    }
}

function updateModelSelection(model) {
    modelSelect.value = model;
    modelLabel.textContent = MODEL_LABELS[model];
    try {
        window.localStorage.setItem(MODEL_STORAGE_KEY, model);
    } catch (error) {
        console.error("Could not save the selected Groq model:", error);
        setKeyStatus("Model changed for this session but could not be saved.", true);
    }
}

function setKeyStatus(message, isError = false) {
    keyStatus.textContent = message;
    keyStatus.classList.toggle("error", isError);
}

function setComposerStatus(message) {
    composerStatus.textContent = message;
    composerStatus.hidden = !message;
}

function openSettings() {
    apiKeyInput.value = "";
    modelSelect.value = getSelectedModel();
    try {
        setKeyStatus(getSavedApiKey() ? "A key is saved in this browser." : "");
    } catch (error) {
        setKeyStatus(error.message, true);
    }
    settingsDialog.showModal();
}

function createMessageElement(role, text = "", imageUrl = null) {
    const message = document.createElement("article");
    message.className = `message ${role === "user" ? "user-message" : "bot-message"}`;

    if (role === "assistant") {
        const avatar = document.createElement("span");
        avatar.className = "message-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = "✳";
        message.append(avatar);
    }

    const content = document.createElement("div");
    content.className = "message-content";
    const label = document.createElement("p");
    label.className = "message-role";
    label.textContent = role === "user" ? "You" : "Usman’s AI";
    content.append(label);

    const messageText = document.createElement("div");
    messageText.className = "message-text";
    messageText.textContent = text;
    if (imageUrl) {
        const image = document.createElement("img");
        image.className = "message-attachment";
        image.src = imageUrl;
        image.alt = "Image attached to the message";
        messageText.append(image);
    }
    content.append(messageText);
    message.append(content);
    chatBody.append(message);
    chatBody.scrollTop = chatBody.scrollHeight;
    return { message, messageText };
}

function createTypingMessage() {
    const { message, messageText } = createMessageElement("assistant");
    const indicator = document.createElement("div");
    indicator.className = "typing-indicator";
    indicator.setAttribute("aria-label", "Assistant is thinking");
    for (let index = 0; index < 3; index += 1) {
        indicator.append(document.createElement("span"));
    }
    messageText.append(indicator);
    return { message, messageText };
}

function setAttachedImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        setComposerStatus("Please choose an image file.");
        return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
        setComposerStatus("Choose an image smaller than 10 MB.");
        return;
    }

    const reader = new FileReader();
    reader.addEventListener("load", () => {
        if (typeof reader.result !== "string") {
            setComposerStatus("Could not read that image. Please try another.");
            return;
        }
        attachedImage = {
            dataUrl: reader.result,
            mimeType: file.type,
            name: file.name
        };
        filePreview.src = reader.result;
        attachmentName.textContent = file.name;
        attachmentPreview.hidden = false;
        setComposerStatus("");
    });
    reader.addEventListener("error", () => setComposerStatus("Could not read that image. Please try another."));
    reader.readAsDataURL(file);
}

function clearAttachedImage() {
    attachedImage = null;
    fileInput.value = "";
    filePreview.removeAttribute("src");
    attachmentName.textContent = "";
    attachmentPreview.hidden = true;
}

async function requestGroqResponse() {
    const apiKey = getSavedApiKey();
    if (!apiKey) {
        throw new Error("Add your Groq API key in settings to start chatting.");
    }

    const response = await fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: getSelectedModel(),
            messages: conversation,
            temperature: 0.7,
            max_completion_tokens: 1024
        })
    });

    const responseText = await response.text();
    let data;
    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        throw new Error(`Groq returned an unreadable response (HTTP ${response.status}).`);
    }

    if (!response.ok) {
        const detail = data.error?.message || response.statusText || "Request failed";
        throw new Error(`Groq API error (HTTP ${response.status}): ${detail}`);
    }

    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("Groq returned an empty response. Please try again.");
    }
    return answer.trim();
}

async function sendMessage(text = messageInput.value.trim()) {
    const message = text.trim();
    if ((!message && !attachedImage) || isSending) return;

    let apiKey;
    try {
        apiKey = getSavedApiKey();
    } catch (error) {
        setComposerStatus(error.message);
        return;
    }
    if (!apiKey) {
        openSettings();
        setKeyStatus("Add your Groq API key to start chatting.");
        return;
    }
    setComposerStatus("");

    const image = attachedImage;
    if (image && getSelectedModel() !== VISION_MODEL) {
        setComposerStatus("Image questions need Qwen. Open key settings and switch the chat model to Qwen 3.8.");
        return;
    }
    const prompt = message || "What is in this image?";
    const messageContent = image
        ? [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: image.dataUrl } }
        ]
        : prompt;

    welcomeCard.hidden = true;
    createMessageElement("user", message, image?.dataUrl || null);
    const userTurn = { role: "user", content: messageContent };
    conversation.push(userTurn);
    messageInput.value = "";
    messageInput.style.height = "auto";
    clearAttachedImage();
    emojiPicker.classList.remove("show");
    isSending = true;
    sendButton.disabled = true;
    newChatButton.disabled = true;

    const { messageText } = createTypingMessage();
    const indicator = messageText.querySelector(".typing-indicator");

    try {
        const answer = await requestGroqResponse();
        messageText.replaceChildren(document.createTextNode(answer));
        conversation.push({ role: "assistant", content: answer });
    } catch (error) {
        console.error("Groq request failed:", error);
        conversation.pop();
        messageText.textContent = error instanceof Error
            ? error.message
            : "Something went wrong while contacting Groq. Please try again.";
        messageText.classList.add("request-error");
        messageText.setAttribute("role", "alert");
    } finally {
        indicator?.remove();
        isSending = false;
        sendButton.disabled = false;
        newChatButton.disabled = false;
        messageInput.focus();
        chatBody.scrollTop = chatBody.scrollHeight;
    }
}

emojis.forEach((emoji) => {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = emoji;
    option.setAttribute("aria-label", `Add ${emoji}`);
    option.addEventListener("click", () => {
        messageInput.value += emoji;
        messageInput.focus();
        emojiPicker.classList.remove("show");
    });
    emojiPicker.append(option);
});

chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage();
});

messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 150)}px`;
});

fileUploadButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => setAttachedImage(fileInput.files?.[0]));
document.querySelector("#file-cancel").addEventListener("click", clearAttachedImage);

emojiButton.addEventListener("click", () => emojiPicker.classList.toggle("show"));
document.addEventListener("click", (event) => {
    if (!emojiButton.contains(event.target) && !emojiPicker.contains(event.target)) {
        emojiPicker.classList.remove("show");
    }
});

document.querySelector("#settings-button").addEventListener("click", openSettings);
document.querySelector("#footer-settings").addEventListener("click", openSettings);

keyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
        setKeyStatus("Enter your Groq API key first.", true);
        apiKeyInput.focus();
        return;
    }
    try {
        window.localStorage.setItem(STORAGE_KEY, apiKey);
        apiKeyInput.value = "";
        setKeyStatus("Key saved in this browser. You’re ready to chat.");
    } catch (error) {
        console.error("Could not save the Groq API key:", error);
        setKeyStatus("Could not save the key in this browser. Check storage permissions.", true);
    }
});

document.querySelector("#toggle-key-visibility").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const isHidden = apiKeyInput.type === "password";
    apiKeyInput.type = isHidden ? "text" : "password";
    button.textContent = isHidden ? "Hide" : "Show";
    button.setAttribute("aria-label", isHidden ? "Hide API key" : "Show API key");
});

clearKeyButton.addEventListener("click", () => {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
        apiKeyInput.value = "";
        setKeyStatus("Saved key removed from this browser.");
    } catch (error) {
        console.error("Could not remove the Groq API key:", error);
        setKeyStatus("Could not remove the key. Check browser storage permissions.", true);
    }
});

modelSelect.addEventListener("change", () => {
    const currentModel = getSelectedModel();
    if (conversation.length > 0) {
        modelSelect.value = currentModel;
        setKeyStatus("Start a new chat before switching models to keep the conversation consistent.", true);
        return;
    }
    updateModelSelection(modelSelect.value);
    setKeyStatus("Model preference saved in this browser.");
});

settingsDialog.addEventListener("click", (event) => {
    if (event.target === settingsDialog) settingsDialog.close();
});

document.querySelector("#new-chat-button").addEventListener("click", () => {
    if (isSending) return;
    conversation.length = 0;
    chatBody.querySelectorAll(".message").forEach((message) => message.remove());
    welcomeCard.hidden = false;
    messageInput.value = "";
    messageInput.style.height = "auto";
    clearAttachedImage();
    messageInput.focus();
});

document.querySelectorAll(".suggestion-card").forEach((card) => {
    card.addEventListener("click", () => {
        const prompt = card.dataset.prompt || "";
        messageInput.value = prompt;
        messageInput.focus();
        messageInput.setSelectionRange(prompt.length, prompt.length);
        messageInput.dispatchEvent(new Event("input"));
    });
});

updateModelSelection(getSelectedModel());


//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