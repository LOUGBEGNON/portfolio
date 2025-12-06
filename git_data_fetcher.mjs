import fetch from "node-fetch";
import fs from "fs";
import dotenv from "dotenv";

dotenv.config();

const openSource = {
  githubConvertedToken: process.env.GITHUB_TOKEN,
  githubUserName: process.env.GITHUB_USERNAME,
};


// Langages pour les icônes (comme dans l'original)
const languages_icons = {
  Python: "logos-python",
  "Jupyter Notebook": "logos-jupyter",
  HTML: "logos-html-5",
  CSS: "logos-css-3",
  JavaScript: "logos-javascript",
  TypeScript: "logos-typescript-icon",
  "C#": "logos-c-sharp",
  Java: "logos-java",
  Shell: "simple-icons:shell",
  Ruby: "logos:ruby",
  PHP: "logos-php",
  Dockerfile: "simple-icons:docker",
  Rust: "logos-rust",
  Go: "logos-go",
  "C++": "logos-c-plusplus",
  C: "logos-c",
  Swift: "logos-swift",
  Kotlin: "logos-kotlin-icon",
  "Vue.js": "logos-vue",
  React: "logos-react",
  Angular: "logos-angular-icon",
  "Node.js": "logos-nodejs-icon",
};

const baseUrl = "https://api.github.com/graphql";
const headers = {
  "Content-Type": "application/json",
  Authorization: "bearer " + openSource.githubConvertedToken,
};

// ============================================================================
// 1. REQUÊTES GRAPHQl EXISTANTES (conservées de l'original)
// ============================================================================

const query_pr = {
  query: `
	query {
	  user(login: "${openSource.githubUserName}"){
	    pullRequests(last: 100, orderBy: {field: CREATED_AT, direction: DESC}){
      totalCount
      nodes{
        id
        title
        url
        state
	      mergedBy {
	          avatarUrl
	          url
	          login
	      }
	      createdAt
	      number
        changedFiles
	      additions
	      deletions
        baseRepository {
	          name
	          url
	          owner {
	            avatarUrl
	            login
	            url
	          }
	        }
      }
    }
	}
}
	`,
};

const query_issue = {
  query: `query{
		user(login: "${openSource.githubUserName}") {
    issues(last: 100, orderBy: {field:CREATED_AT, direction: DESC}){
      totalCount
      nodes{
      	id
        closed
        title
        createdAt
        url
        number
        assignees(first:100){
          nodes{
            avatarUrl
            name
            url
          }
        }
        repository{
          name
          url
          owner{
            login
            avatarUrl
            url
          }
        }
      }
    }
  }
	}`,
};

const query_org = {
  query: `query{
	user(login: "${openSource.githubUserName}") {
	    repositoriesContributedTo(last: 100){
	      totalCount
	      nodes{
	        owner{
	          login
	          avatarUrl
	          __typename
	        }
	      }
	    }
	  }
	}`,
};

const query_pinned_projects = {
  query: `
	query { 
	  user(login: "${openSource.githubUserName}") { 
	    pinnedItems(first: 6, types: REPOSITORY) {
	      totalCount
	      nodes{
	        ... on Repository{
	          id
		          name
		          createdAt,
		          url,
		          description,
		          isFork,
		          languages(first:10){
		            nodes{
		              name
		            }
		          }
	        }
	      }
		  }
	  }
	}
	`,
};

// ============================================================================
// 2. NOUVELLE REQUÊTE POUR TOUS LES DÉPÔTS PUBLICS
// ============================================================================

const query_all_repositories = {
  query: `
    query($cursor: String) {
      user(login: "${openSource.githubUserName}") {
        repositories(
          first: 100,
          after: $cursor,
          ownerAffiliations: OWNER,
          isFork: false,
          orderBy: {field: UPDATED_AT, direction: DESC}
        ) {
          totalCount
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            name
            description
            url
            homepageUrl
            isPrivate
            isFork
            isArchived
            isTemplate
            createdAt
            updatedAt
            pushedAt
            primaryLanguage {
              name
              color
            }
            languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
              edges {
                size
                node {
                  name
                }
              }
            }
            stargazerCount
            forkCount
            diskUsage
            licenseInfo {
              name
            }
            repositoryTopics(first: 20) {
              nodes {
                topic {
                  name
                }
              }
            }
            defaultBranchRef {
              name
            }
          }
        }
      }
    }
  `,
};

// ============================================================================
// 3. FONCTIONS DE RÉCUPÉRATION AVEC SAUVEGARDE DANS LES FICHIERS ORIGINAUX
// ============================================================================

// Fonction utilitaire pour écrire dans les fichiers
const writeToFile = (filename, data) => {
  const path = `./src/shared/opensource/${filename}`;

  // Créer le dossier s'il n'existe pas
  const dir = './src/shared/opensource';
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`📁 Dossier créé: ${dir}`);
  }

  fs.writeFile(path, JSON.stringify(data, null, 2), (err) => {
    if (err) {
      console.error(`❌ Erreur écriture ${filename}:`, err.message);
    } else {
      console.log(`✅ ${filename} sauvegardé (${data.data?.length || 0} éléments)`);
    }
  });
};

// Fonction pour récupérer tous les dépôts publics
const fetchAllRepositories = async () => {
  console.log("\n📦 Fetching ALL Public Repositories Data...");

  let allRepos = [];
  let hasNextPage = true;
  let endCursor = null;
  let totalCount = 0;

  try {
    while (hasNextPage) {
      const variables = endCursor ? { cursor: endCursor } : {};

      const response = await fetch(baseUrl, {
        method: "POST",
        headers: headers,
        body: JSON.stringify({
          query: query_all_repositories.query,
          variables: variables,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();

      if (result.errors) {
        throw new Error(result.errors[0].message);
      }

      const userData = result.data.user;
      const repos = userData.repositories.nodes;
      const pageInfo = userData.repositories.pageInfo;

      totalCount = userData.repositories.totalCount;

      // Filtrer seulement les dépôts publics
      const publicRepos = repos.filter(repo => !repo.isPrivate);
      allRepos = [...allRepos, ...publicRepos];

      hasNextPage = pageInfo.hasNextPage;
      endCursor = pageInfo.endCursor;

      console.log(`  Lot: ${publicRepos.length} dépôts publics (total: ${allRepos.length})`);

      if (hasNextPage) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }

    // Formater les données comme dans l'original
    const formattedRepos = allRepos.map(repo => {
      const languages = repo.languages.edges.map(edge => ({
        name: edge.node.name,
        iconifyClass: languages_icons[edge.node.name] || "logos:github-icon",
      }));

      return {
        id: Math.random().toString(36).substr(2, 9), // ID temporaire
        name: repo.name,
        description: repo.description,
        url: repo.url,
        homepageUrl: repo.homepageUrl,
        createdAt: repo.createdAt,
        updatedAt: repo.updatedAt,
        pushedAt: repo.pushedAt,
        isFork: repo.isFork,
        isArchived: repo.isArchived,
        isTemplate: repo.isTemplate,
        primaryLanguage: repo.primaryLanguage,
        languages: languages,
        stargazerCount: repo.stargazerCount,
        forkCount: repo.forkCount,
        diskUsage: repo.diskUsage,
        licenseInfo: repo.licenseInfo,
        topics: repo.repositoryTopics.nodes.map(node => node.topic.name),
        defaultBranch: repo.defaultBranchRef?.name,
      };
    });

    const output = {
      data: formattedRepos,
      totalCount: formattedRepos.length,
      totalPublicRepos: formattedRepos.length,
      totalAllRepos: totalCount,
      fetched_at: new Date().toISOString(),
    };

    writeToFile("all_repositories.json", output);

  } catch (error) {
    console.error("❌ Erreur récupération dépôts:", error.message);
  }
};

// ============================================================================
// 4. FONCTIONS ORIGINALES (avec améliorations)
// ============================================================================

const fetchPullRequests = () => {
  console.log("\n🔀 Fetching Pull Request Data...");

  fetch(baseUrl, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(query_pr),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.errors) {
        throw new Error(data.errors[0].message);
      }

      var cropped = { data: [] };
      cropped["data"] = data["data"]["user"]["pullRequests"]["nodes"];

      var open = 0;
      var closed = 0;
      var merged = 0;
      for (var i = 0; i < cropped["data"].length; i++) {
        if (cropped["data"][i]["state"] === "OPEN") open++;
        else if (cropped["data"][i]["state"] === "MERGED") merged++;
        else closed++;
      }

      cropped["open"] = open;
      cropped["closed"] = closed;
      cropped["merged"] = merged;
      cropped["totalCount"] = cropped["data"].length;

      writeToFile("pull_requests.json", cropped);
    })
    .catch((error) => console.error("❌ Erreur PR:", error.message));
};

const fetchIssues = () => {
  console.log("\n🎯 Fetching Issues Data...");

  fetch(baseUrl, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(query_issue),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.errors) {
        throw new Error(data.errors[0].message);
      }

      var cropped = { data: [] };
      cropped["data"] = data["data"]["user"]["issues"]["nodes"];

      var open = 0;
      var closed = 0;
      for (var i = 0; i < cropped["data"].length; i++) {
        if (cropped["data"][i]["closed"] === false) open++;
        else closed++;
      }

      cropped["open"] = open;
      cropped["closed"] = closed;
      cropped["totalCount"] = cropped["data"].length;

      writeToFile("issues.json", cropped);
    })
    .catch((error) => console.error("❌ Erreur Issues:", error.message));
};

const fetchOrganizations = () => {
  console.log("\n🏢 Fetching Organization Data...");

  fetch(baseUrl, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(query_org),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.errors) {
        throw new Error(data.errors[0].message);
      }

      const orgs = data["data"]["user"]["repositoriesContributedTo"]["nodes"];
      var newOrgs = { data: [] };

      for (var i = 0; i < orgs.length; i++) {
        var obj = orgs[i]["owner"];
        if (obj["__typename"] === "Organization") {
          var flag = 0;
          for (var j = 0; j < newOrgs["data"].length; j++) {
            if (JSON.stringify(obj) === JSON.stringify(newOrgs["data"][j])) {
              flag = 1;
              break;
            }
          }
          if (flag === 0) {
            newOrgs["data"].push(obj);
          }
        }
      }

      newOrgs["totalCount"] = newOrgs["data"].length;

      writeToFile("organizations.json", newOrgs);
    })
    .catch((error) => console.error("❌ Erreur Organizations:", error.message));
};

const fetchPinnedProjects = () => {
  console.log("\n📌 Fetching Pinned Projects Data...");

  fetch(baseUrl, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(query_pinned_projects),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.errors) {
        throw new Error(data.errors[0].message);
      }

      const projects = data["data"]["user"]["pinnedItems"]["nodes"];
      var newProjects = { data: [] };

      for (var i = 0; i < projects.length; i++) {
        var obj = projects[i];
        var langobjs = obj["languages"]["nodes"];
        var newLangobjs = [];

        for (var j = 0; j < langobjs.length; j++) {
          if (langobjs[j]["name"] in languages_icons) {
            newLangobjs.push({
              name: langobjs[j]["name"],
              iconifyClass: languages_icons[langobjs[j]["name"]],
            });
          } else {
            newLangobjs.push({
              name: langobjs[j]["name"],
              iconifyClass: "logos:github-icon",
            });
          }
        }

        obj["languages"] = newLangobjs;
        newProjects["data"].push(obj);
      }

      newProjects["totalCount"] = newProjects["data"].length;

      writeToFile("projects.json", newProjects);
    })
    .catch((error) => console.error("❌ Erreur Pinned Projects:", error.message));
};

// ============================================================================
// 5. FONCTION POUR GÉNÉRER UN RÉSUMÉ STATISTIQUE
// ============================================================================

const generateSummary = () => {
  console.log("\n📊 Génération du résumé...");

  try {
    // Lire tous les fichiers générés
    const files = [
      "pull_requests.json",
      "issues.json",
      "organizations.json",
      "projects.json",
      "all_repositories.json"
    ];

    const summary = {
      generated_at: new Date().toISOString(),
      username: openSource.githubUserName,
      stats: {}
    };

    files.forEach(file => {
      const path = `./src/shared/opensource/${file}`;
      if (fs.existsSync(path)) {
        try {
          const data = JSON.parse(fs.readFileSync(path, 'utf8'));
          summary.stats[file.replace('.json', '')] = {
            count: data.data?.length || data.totalCount || 0,
            fetched: true
          };
        } catch (e) {
          summary.stats[file.replace('.json', '')] = { fetched: false, error: e.message };
        }
      }
    });

    // Écrire le résumé
    writeToFile("summary.json", summary);

    // Afficher un résumé console
    console.log("\n" + "=".repeat(50));
    console.log("📈 RÉSUMÉ DE L'EXTRACTION");
    console.log("=".repeat(50));

    Object.entries(summary.stats).forEach(([key, value]) => {
      if (value.fetched) {
        console.log(`✓ ${key.padEnd(20)}: ${value.count} éléments`);
      } else {
        console.log(`✗ ${key.padEnd(20)}: ÉCHEC`);
      }
    });
    console.log("=".repeat(50));

  } catch (error) {
    console.error("Erreur génération résumé:", error.message);
  }
};

// ============================================================================
// 6. FONCTION PRINCIPALE
// ============================================================================

const main = async () => {
  console.log("🚀 Démarrage de l'extraction GitHub...");
  console.log(`👤 Utilisateur: ${openSource.githubUserName}`);
  console.log("=".repeat(50));

  try {
    // Exécuter toutes les récupérations en parallèle (sauf all_repositories qui est async)
    await Promise.all([
      fetchPullRequests(),
      fetchIssues(),
      fetchOrganizations(),
      fetchPinnedProjects(),
      fetchAllRepositories() // Cette fonction est async
    ]);

    // Attendre un peu que tous les fichiers soient écrits
    setTimeout(() => {
      generateSummary();
      console.log("\n🎉 Extraction terminée avec succès !");
      console.log("📁 Les fichiers sont disponibles dans: ./src/shared/opensource/");
    }, 2000);

  } catch (error) {
    console.error("❌ Erreur principale:", error.message);
  }
};

// Démarrer l'extraction
main();