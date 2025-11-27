const API_BASE = "http://localhost:3000/api";

let currentUserId = null;

function showMessage(msg) {
  alert(msg);
}

function formatDate(dateString) {
  if (!dateString) return "";
  const d = new Date(dateString);
  return d.toLocaleString();
}

async function loadUsers() {
  try {
    const res = await fetch(`${API_BASE}/users`);
    const users = await res.json();

    const select = document.getElementById("currentUserSelect");
    select.innerHTML = "";

    if (users.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No users yet";
      select.appendChild(opt);
      currentUserId = null;
      updateCurrentUserProfile(null);
      return;
    }

    users.forEach((u) => {
      const opt = document.createElement("option");
      opt.value = u.id;
      opt.textContent = u.username;
      select.appendChild(opt);
    });

    if (!currentUserId) {
      currentUserId = users[0].id;
    }

    select.value = currentUserId;
    await loadCurrentUserProfile();
  } catch (err) {
    console.error(err);
    showMessage("Failed to load users");
  }
}

async function loadCurrentUserProfile() {
  if (!currentUserId) {
    updateCurrentUserProfile(null);
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/users/${currentUserId}`);
    const user = await res.json();
    updateCurrentUserProfile(user);
  } catch (err) {
    console.error(err);
    updateCurrentUserProfile(null);
  }
}

function updateCurrentUserProfile(user) {
  const box = document.getElementById("currentUserProfile");
  if (!user) {
    box.innerHTML = "<p>No user selected.</p>";
    return;
  }
  box.innerHTML = `
    <h3>@${user.username}</h3>
    <p>${user.full_name || ""}</p>
    <p>${user.bio || ""}</p>
    <p class="profile-meta">
      Followers: <strong>${user.followerCount}</strong> • Following:
      <strong>${user.followingCount}</strong>
    </p>
  `;
}

async function loadPosts() {
  try {
    const res = await fetch(`${API_BASE}/posts`);
    const posts = await res.json();
    renderPosts(posts);
  } catch (err) {
    console.error(err);
    showMessage("Failed to load posts");
  }
}

function renderPosts(posts) {
  const container = document.getElementById("postsContainer");
  container.innerHTML = "";

  if (!posts.length) {
    container.innerHTML = "<p>No posts yet.</p>";
    return;
  }

  posts.forEach((post) => {
    const div = document.createElement("div");
    div.className = "post";
    div.dataset.postId = post.id;

    div.innerHTML = `
      <div class="post-header">
        <span class="post-username">@${post.username}</span>
        <span class="post-date">${formatDate(post.created_at)}</span>
      </div>
      <div class="post-content">${post.content}</div>
      <div class="post-actions">
        <button class="like-btn">Like</button>
        <span class="counter-pill like-count">${post.likeCount} likes</span>
        <span class="counter-pill comment-count">${post.commentCount} comments</span>
      </div>
      <div class="comments">
        <div class="comments-list"></div>
        <form class="comment-form">
          <textarea rows="2" placeholder="Write a comment..." required></textarea>
          <button type="submit">Comment</button>
        </form>
      </div>
    `;

    const likeBtn = div.querySelector(".like-btn");
    likeBtn.addEventListener("click", () => handleLikeClick(post.id, div));

    const commentForm = div.querySelector(".comment-form");
    commentForm.addEventListener("submit", (e) =>
      handleCommentSubmit(e, post.id, div)
    );

    loadCommentsForPost(post.id, div);

    container.appendChild(div);
  });
}

async function handleLikeClick(postId, postElement) {
  if (!currentUserId) {
    showMessage("Select a user first.");
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/posts/${postId}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUserId }),
    });
    const data = await res.json();
    const likeCountSpan = postElement.querySelector(".like-count");
    likeCountSpan.textContent = `${data.likeCount} likes`;
  } catch (err) {
    console.error(err);
    showMessage("Failed to like/unlike");
  }
}

async function loadCommentsForPost(postId, postElement) {
  try {
    const res = await fetch(`${API_BASE}/posts/${postId}/comments`);
    const comments = await res.json();
    const list = postElement.querySelector(".comments-list");
    list.innerHTML = "";
    comments.forEach((c) => {
      const item = document.createElement("div");
      item.className = "comment";
      item.innerHTML = `<strong>@${c.username}:</strong> ${c.content}`;
      list.appendChild(item);
    });

    const commentCountSpan = postElement.querySelector(".comment-count");
    commentCountSpan.textContent = `${comments.length} comments`;
  } catch (err) {
    console.error(err);
  }
}

async function handleCommentSubmit(e, postId, postElement) {
  e.preventDefault();
  if (!currentUserId) {
    showMessage("Select a user first.");
    return;
  }
  const textarea = e.target.querySelector("textarea");
  const content = textarea.value.trim();
  if (!content) return;

  try {
    const res = await fetch(`${API_BASE}/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUserId, content }),
    });
    const newComment = await res.json();
    textarea.value = "";

    const list = postElement.querySelector(".comments-list");
    const item = document.createElement("div");
    item.className = "comment";
    item.innerHTML = `<strong>@${newComment.username}:</strong> ${newComment.content}`;
    list.appendChild(item);

    const comments = list.querySelectorAll(".comment").length;
    const commentCountSpan = postElement.querySelector(".comment-count");
    commentCountSpan.textContent = `${comments} comments`;
  } catch (err) {
    console.error(err);
    showMessage("Failed to add comment");
  }
}

async function handleCreateUser(e) {
  e.preventDefault();
  const username = document.getElementById("usernameInput").value.trim();
  const fullName = document.getElementById("fullNameInput").value.trim();
  const bio = document.getElementById("bioInput").value.trim();

  if (!username) {
    showMessage("Username is required");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, fullName, bio }),
    });

    if (!res.ok) {
      const err = await res.json();
      showMessage(err.error || "Failed to create user");
      return;
    }

    const user = await res.json();
    currentUserId = user.id;

    document.getElementById("createUserForm").reset();
    await loadUsers();
    await loadPosts();
  } catch (err) {
    console.error(err);
    showMessage("Failed to create user");
  }
}

async function handleCreatePost(e) {
  e.preventDefault();
  if (!currentUserId) {
    showMessage("Select a user first.");
    return;
  }
  const content = document.getElementById("postContentInput").value.trim();
  if (!content) return;

  try {
    const res = await fetch(`${API_BASE}/posts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUserId, content }),
    });

    if (!res.ok) {
      showMessage("Failed to create post");
      return;
    }

    document.getElementById("createPostForm").reset();
    await loadPosts();
    await loadCurrentUserProfile();
  } catch (err) {
    console.error(err);
    showMessage("Failed to create post");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  document
    .getElementById("createUserForm")
    .addEventListener("submit", handleCreateUser);

  document
    .getElementById("createPostForm")
    .addEventListener("submit", handleCreatePost);

  document
    .getElementById("currentUserSelect")
    .addEventListener("change", async (e) => {
      currentUserId = Number(e.target.value) || null;
      await loadCurrentUserProfile();
    });

  await loadUsers();
  await loadPosts();
});
