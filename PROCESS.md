My server allows users to not only create, list, and read notes, but it also allows them to favorite, list only favorites, and delete notes. I thought it would be nice to add this extra functionality to allow Claude to do more.

Claude helped me set up the server connections as well as helped me to understand how the tools I wanted it to create worked. It walked me through how exactly some of the tools' code worked, like when I asked it "Please show me how to tell whether a note is favorited with the code," it took me to where the toggle code was within the files and even explained to me how to unfavorite a note when I asked it "So if I ask you to favorite a note twice it would become unfavorited?"

An error I encountered was when Claude was reading back to me the tools it helped me create and mistakenly told me it created four new ones instead of three. I asked it to clarify and it amended its statement to accurately reflect the true amount of tools the server has.

From my understanding the MCP server works like this: the project folder contains a .mcp.json file that contains information an AI would need to know to start a server and access certain tools. Then, the index.js file actually allows the AI to use the functions or tools for the server.

If I had to do this again, I guess I'd choose a different server to build? This one was simple to follow and allowed me to gain a better grasp on MCP servers, so I guess next time I'd try to come up with my own foundation.