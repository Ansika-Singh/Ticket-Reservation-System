# Cassandra DB
 
## Dependency
 
```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-cassandra</artifactId>
</dependency>
```
 
## Overview
 
Cassandra is used to maintain billions of records by spreading them across many nodes.
 
## Write Flow
 
A write is not saved straight into the data files on disk. It is recorded in two places at the same time:
 
```
Incoming Write
      |
      +--> 1. Commit Log (on disk, used for crash recovery)
      |
      +--> 2. Memtable (in RAM, temporary storage)
                  |
                  v
      3. When the memtable is full, it is flushed to disk as an SSTable
```
 
## Partitioning
 
Cassandra stores data across multiple nodes in a distributed way. The partition key is hashed to decide which node stores each piece of data. **This is called PARTITIONING.**
 
## Cluster
 
A group of nodes that work together is called a **cluster**.
 
## Commands to Run
 
1. Start the container:
```bash
docker start cassandra-db
```
2. Check running containers:
```bash
docker ps
```
3. Open the CQL shell:
```bash
docker exec -it cassandra-db cqlsh
```
4. List keyspaces:
```
cqlsh> DESC KEYSPACES;
```




## Configuration
 
Add the following to `src/main/resources/application.properties`:
 
```properties
spring.cassandra.contact-points=localhost:9042
spring.cassandra.local-datacenter=datacenter1
spring.cassandra.keyspace-name=springboot_db
spring.cassandra.schema-action=create_if_not_exists
```
 
Equivalent `application.yml`:
 
```yaml
spring:
  cassandra:
    contact-points: localhost:9042
    local-datacenter: datacenter1
    keyspace-name: cql_pratice
    schema-action: create_if_not_exists
```
 
### Notes
 
- **Datacenter:** A datacenter is a logical group of Cassandra nodes. The Docker image names it `datacenter1` by default.
 
